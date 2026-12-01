# Task 7.10 Spec: JobThaiScraper Hygiene, `--sources` CLI Flag, JobsDB Default Disable & CI/Local Source Split

## 1. Metadata & References

- **Task ID**: 7.10
- **Date**: 2026-12-01
- **Baseline**: Commit `cc9a6c9` (`main...origin/main`, clean working tree, following Task 7.9.1). Baseline hermetic test suite: 281 tests passing (`uv run python -m unittest discover tests`).
- **Target paths for Task 7.10 (complete allowed list for Stage 02/03 scope check)**:
  - **Edit**:
    - `src/scrapers/jobthai.py`
    - `src/scrapers/__init__.py`
    - `main.py`
    - `.github/workflows/scraper_cron.yml` *(CI workflow edit: approved in Task 7.10 scope; still requires explicit user approval before `git push` per `AGENTS.md`)*
    - `tests/test_scrapers.py`
    - `tests/test_cli.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.10 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `surgical-patch`.

## 2. Goal

Harden `JobThaiScraper` with industrial-engineering noise filtering, pre-parse ID deduplication, and a `MAX_DETAIL_FETCHES` cap; disable `JobsDBScraper` from default runs (Cloudflare WAF HTTP 403); and add a validated `--sources` CLI flag so CI runs `jobthai` cleanly while local routines can run `blognone` on residential IP.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file edited or created in Task 7.10 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Zero new Python or npm dependencies. Do NOT modify `requirements.txt`, `requirements.lock`, `web/`, `src/storage/schema.py`, or `AGENTS.md`. Do NOT change `LLM_PROVIDER=gemini` default or enable Anthropic/Claude Haiku.
- **No WAF Bypass**: Never attempt to bypass Cloudflare WAF on `JobsDBScraper` (no headless browser, proxy, stealth headers, or cookie tricks). Simply exclude `jobsdb` from `DEFAULT_SOURCES` while keeping it explicitly selectable via `--sources jobsdb` if ever needed.
- **Repository Invariants**:
  - Job ID prefixes preserved: `jobsdb_{id}`, `blognone_{id}`, `jobthai_{id}`.
  - Empty env vars treated as unset (`(os.getenv("SCRAPER_SOURCES") or "").strip()`). Never import `main` from `src/`.
  - `StateManager` contract preserved: `filter_new_jobs` remains the authoritative unseen filter; `JobThaiScraper` still skips detail fetches for `known_ids` without dropping them from `scrape()` output (matching `JobsDBScraper` and existing `test_jobthai_skips_detail_fetch_for_known_ids`).
  - `pathlib.Path` + `encoding="utf-8"` on Windows.
  - Hermetic tests: zero outbound network, patch `time.sleep`, blank `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_*`, `LLM_PROVIDER`, `SCRAPER_SOURCES` where relevant.
- **Safety**: Never run `python main.py run|alert|analyze`, `python notifier.py`, Turso SQL writes, `gh workflow run|enable|disable`, or `git commit` / `git push` without explicit user approval.

## 4. Current Behavior (Evidence)

1. **`JobThaiScraper` lacks industrial-engineering noise filtering (`src/scrapers/jobthai.py:166-291`)**:
   - Searching broad terms like `engineer` or `data` on JobThai returns factory/industrial roles (`Mechanical Engineer`, `Electrical Engineer`, `Process Engineer`, `Maintenance Engineer`, `Civil Engineer`, `Production Engineer`, `PLC Engineer`, `HVAC Engineer`, `วิศวกรเครื่องกล`, `วิศวกรไฟฟ้า`, `วิศวกรซ่อมบำรุง`, `วิศวกรการผลิต`, `วิศวกรโยธา`, `วิศวกรโรงงาน`).
   - Because `DEFAULT_TITLE_FILTER` in `main.py:52-57` includes generic `"engineer"` and `"วิศวกร"`, those industrial jobs currently pass `filter_relevant_jobs`, trigger unnecessary detail fetches (`getJobRawData`), and waste Gemini extraction quota.
2. **`JobThaiScraper` dedupes AFTER `_parse_job` and has no `MAX_DETAIL_FETCHES` cap (`src/scrapers/jobthai.py:201-208,273-284`)**:
   - Line 277 calls `self._parse_job(item, known_ids=known_ids)` **before** checking `job.id in seen_ids` (line 278). When the same job appears under multiple keywords, `JobThaiScraper` sleeps (`time.sleep(self.REQUEST_DELAY)`) and executes a redundant `getJobRawData` GraphQL POST before discarding the duplicate.
   - Unlike `JobsDBScraper.MAX_DETAIL_FETCHES = 60` (`src/scrapers/jobsdb.py:45,176-185`), `JobThaiScraper` has no per-run detail-fetch cap, risking long CI runtimes when many unseen listings appear.
3. **`JobsDBScraper` runs by default and there is no `--sources` selector (`src/scrapers/__init__.py:14-23`, `main.py:107-137,519-605`, `.github/workflows/scraper_cron.yml:81`)**:
   - `get_active_scrapers()` unconditionally returns `[JobsDBScraper(), BlognoneScraper(), JobThaiScraper()]`.
   - On GitHub Actions datacenter IPs, both `JobsDBScraper` and `BlognoneScraper` hit HTTP `403`, wasting request cycles and log noise on every daily cron run (`scraper_cron.yml:81` runs `uv run python main.py run --all --limit 30`).
   - There is no CLI flag to run a single source (such as `python main.py run --sources blognone` from a local residential-IP routine or `--sources jobthai` in CI).

## 5. Proposed Changes

### 5.1 `src/scrapers/jobthai.py`

1. **Module-level Industrial Noise Filter (with Software/Tech Rescue Guard)**:
   ```python
   INDUSTRIAL_NOISE_EN: tuple[str, ...] = (
       "mechanical",
       "electrical",
       "process",
       "maintenance",
       "civil",
       "chemical",
       "production",
       "factory",
       "plc",
       "hvac",
       "industrial",
       "manufacturing",
       "piping",
       "metallurgy",
       "instrumentation",
       "welding",
       "cnc",
       "boiler",
       "structural",
       "geotechnical",
       "mechatronics",
       "safety officer",
       "qc engineer",
       "qa/qc engineer",
   )

   INDUSTRIAL_NOISE_TH: tuple[str, ...] = (
       "วิศวกรเครื่องกล",
       "เครื่องกล",
       "วิศวกรไฟฟ้า",
       "วิศวกรซ่อมบำรุง",
       "ซ่อมบำรุง",
       "วิศวกรการผลิต",
       "วิศวกรผลิต",
       "วิศวกรโยธา",
       "โยธา",
       "วิศวกรโรงงาน",
       "วิศวกรเคมี",
       "วิศวกรอุตสาหการ",
       "ช่างไฟฟ้า",
       "ช่างซ่อมบำรุง",
       "จป.",
   )

   TECH_RESCUE_EN: tuple[str, ...] = (
       "software",
       "backend",
       "back-end",
       "frontend",
       "front-end",
       "fullstack",
       "full-stack",
       "full stack",
       "developer",
       "programmer",
       "devops",
       "sre",
       "site reliability",
       "cloud",
       "data engineer",
       "data analyst",
       "data scientist",
       "analytics engineer",
       "machine learning",
       "ai engineer",
       "qa automation",
       "test automation",
       "sdet",
       "python",
       "java",
       "javascript",
       "typescript",
       "golang",
       "node.js",
       "nodejs",
       "react",
       "flutter",
       "ios",
       "android",
       "c#",
       ".net",
       "php",
       "odoo",
       "cybersecurity",
       "network engineer",
       "system engineer",
       "it support",
   )

   TECH_RESCUE_TH: tuple[str, ...] = (
       "โปรแกรมเมอร์",
       "นักพัฒนาซอฟต์แวร์",
       "วิศวกรซอฟต์แวร์",
       "วิศวกรข้อมูล",
       "นักวิเคราะห์ข้อมูล",
       "นักวิทยาศาสตร์ข้อมูล",
       "วิศวกรคลาวด์",
       "ฟูลสแต็ก",
       "แบ็กเอนด์",
       "ฟรอนต์เอนด์",
   )

   def is_industrial_noise_title(title: Optional[str]) -> Optional[str]:
   ```
   - Implementation rules for `is_industrial_noise_title`:
     1. If `title` is empty/whitespace, return `None`.
     2. Check **Tech Rescue** first: compile ASCII boundary regexes `(?<![a-z0-9])<term>(?![a-z0-9])` (case-insensitive) for `TECH_RESCUE_EN` and unanchored substring match for `TECH_RESCUE_TH`. If ANY tech-rescue term matches (e.g., `"Junior Backend Developer (Production Support)"`, `"Data Processing Engineer (Python)"`, `"Software Maintenance Engineer"`, `"Python / Odoo Backend Developer"`), return `None` (keep the job).
     3. Check `INDUSTRIAL_NOISE_EN` with ASCII boundary regexes `(?<![a-z0-9])<term>(?![a-z0-9])` (case-insensitive), so `plc` never matches `replace`/`complicated` and `process` never matches `processing`/`processor`. Return the matched term if found.
     4. Check `INDUSTRIAL_NOISE_TH` with unanchored substring match on `title.lower()`. Return the matched term if found.
     5. Otherwise return `None`.

2. **Pre-Parse ID Normalization, Dedupe, Industrial Filtering & `MAX_DETAIL_FETCHES` Cap in `JobThaiScraper`**:
   - Add class constant `MAX_DETAIL_FETCHES = 60` (matching `JobsDBScraper.MAX_DETAIL_FETCHES`).
   - Initialize `self._detail_fetches = 0` and `self._detail_budget_logged = False` in `__init__` and reset both to `0` / `False` at the start of every `scrape()` call.
   - Add `@staticmethod def _normalize_id(item: Dict[str, Any]) -> Optional[str]`:
     - Returns `None` if `item.get("id")` is missing/empty; otherwise returns `job_id_str` if it already starts with `"jobthai_"` else `f"jobthai_{job_id_str}"`.
   - In `scrape()` loop (`for item in items:`):
     1. Pre-parse ID dedupe: compute `job_id = self._normalize_id(item)`. If `not job_id or job_id in seen_ids`, `continue` **before** calling `_parse_job` (prevents duplicate sleeps and duplicate `getJobRawData` calls across keywords/pages).
     2. Pre-parse industrial noise filter: read `raw_title = str(item.get("jobTitle") or "").strip()`. If `is_industrial_noise_title(raw_title)` is truthy, add `job_id` to `seen_ids`, log at debug/info level, and `continue` **before** calling `_parse_job` (no detail fetch, no sleep, no budget consumed, not counted toward `keyword_count`).
     3. Call `job = self._parse_job(item, known_ids=known_ids)`. If `not job`, `continue`.
     4. Add `job.id` to `seen_ids`, append to `jobs`, increment `keyword_count`.
   - In `_parse_job()`:
     - Use `self._normalize_id(item)` for `job_id`.
     - Guard detail fetching with `known_ids` and `MAX_DETAIL_FETCHES`:
       ```python
       if known_ids and job_id in known_ids:
           description = ""
       elif self.fetch_details:
           if self._detail_fetches >= self.MAX_DETAIL_FETCHES:
               if not self._detail_budget_logged:
                   self._detail_budget_logged = True
                   logger.info(
                       f"[JobThai] Detail fetch budget reached ({self.MAX_DETAIL_FETCHES}); "
                       "skipping remaining detail requests for this run."
                   )
               description = ""
           else:
               self._detail_fetches += 1
               time.sleep(self.REQUEST_DELAY)
               description = self._fetch_job_description(numeric_id)
       else:
           description = ""
       ```
     - Note: When `job_id in known_ids`, `_parse_job` skips `time.sleep`, skips `_fetch_job_description`, does NOT increment `self._detail_fetches`, and returns the `RawJob` with `description=""` (preserving `test_jobthai_skips_detail_fetch_for_known_ids` and `StateManager.filter_new_jobs` behavior).

### 5.2 `src/scrapers/__init__.py`

- Define source registry and default active sources:
  ```python
  from typing import Dict, List, Optional, Sequence, Type

  SCRAPER_REGISTRY: Dict[str, Type[BaseScraper]] = {
      "jobthai": JobThaiScraper,
      "blognone": BlognoneScraper,
      "jobsdb": JobsDBScraper,
  }

  # JobsDB returns HTTP 403 Cloudflare WAF on both CI and residential IPs; keep opt-in via --sources jobsdb.
  DEFAULT_SOURCES: tuple[str, ...] = ("jobthai", "blognone")

  def parse_sources(raw: Optional[str | Sequence[str]]) -> Optional[List[str]]:
  ```
  - `parse_sources(raw)`:
    - If `raw is None`: return `None`.
    - If `isinstance(raw, str)`: split on `","`, strip, lowercase, drop empties. If resulting list is empty (e.g., `""` or `" , "`), return `None` (unset invariant).
    - If sequence: normalize each element (`str(s).strip().lower()`), drop empties; if empty, return `None`.
    - Deduplicate while preserving order.
    - Check every name against `SCRAPER_REGISTRY`. If any unknown name exists, raise `ValueError(f"Unknown scraper source(s): {', '.join(unknown)}. Supported sources: {', '.join(SCRAPER_REGISTRY.keys())}")`.
    - Return the validated list of canonical source names.
- Update `get_active_scrapers(sources: Optional[Sequence[str] | str] = None) -> List[BaseScraper]`:
  - `selected = parse_sources(sources)`
  - `names = selected if selected is not None else list(DEFAULT_SOURCES)`
  - Return `[SCRAPER_REGISTRY[name]() for name in names]`.
- Export `SCRAPER_REGISTRY`, `DEFAULT_SOURCES`, `parse_sources`, `get_active_scrapers`, and all scraper classes in `__all__`.

### 5.3 `main.py`

1. Import `parse_sources` from `src.scrapers`.
2. In `get_config()`:
   - Read optional `SCRAPER_SOURCES` env var via `(os.getenv("SCRAPER_SOURCES") or "").strip()`:
     - `"sources": parse_sources(os.getenv("SCRAPER_SOURCES"))` (returns `None` when unset or blank `""`, honoring CI blank-env invariant).
3. In `run_scrapers(config, limit=None, state=None, storage=None, sources=None) -> list[RawJob]`:
   - Resolve `effective_sources = sources if sources is not None else config.get("sources")`.
   - Call `scrapers = get_active_scrapers(sources=effective_sources)` when `effective_sources is not None` else `get_active_scrapers()` (keeps existing `@patch("main.get_active_scrapers")` unit tests working cleanly with zero-arg default call!).
4. Thread `sources: Optional[List[str]] = None` through:
   - `run_full_pipeline(..., sources: Optional[List[str]] = None)` -> passes `sources=sources` to `run_scrapers(...)`.
   - `run_alert_pipeline(..., sources: Optional[List[str]] = None)` -> passes `sources=sources` to `run_scrapers(...)`.
5. In `build_parser()`:
   - Add `--sources` argument to both `run` and `alert` subparsers:
     ```python
     run_parser.add_argument(
         "--sources",
         type=str,
         default=None,
         help="Comma-separated scraper sources to run (supported: jobthai, blognone, jobsdb; default: jobthai,blognone)",
     )
     ```
     (same `--sources` argument on `alert_parser`).
6. In `main(argv=None) -> int`:
   - Parse `raw_sources = getattr(args, "sources", None)`.
   - Validate via `cli_sources = parse_sources(raw_sources)` (if invalid, log clear error message and return exit code `2` or `1` without running any scraper or touching storage; `ValueError` caught cleanly so `main(["run", "--sources", "invalid"])` returns non-zero `1`).
   - Pass `sources=cli_sources` into `run_full_pipeline(...)` and `run_alert_pipeline(...)` (when `cli_sources is not None`, or pass `sources=cli_sources` when provided; to preserve existing mock tests like `mock_full.assert_called_once()`, pass `sources=cli_sources` only when `cli_sources is not None` OR keep default `sources=None` compatible with `mock_full.assert_called_once()` which does not restrict kwargs, and verify `test_main_defaults_to_run_all` / `test_main_routes_alert` pass unchanged).

### 5.4 `.github/workflows/scraper_cron.yml`

- Update Step 6 (`Run JHunt pipeline`, line 81) from:
  ```yaml
  run: uv run python main.py run --all --limit 30
  ```
  to:
  ```yaml
  run: uv run python main.py run --all --limit 30 --sources jobthai
  ```
- Keep all existing environment variables untouched (`LLM_PROVIDER` stays default `gemini`, no Anthropic secrets added, `PYTHONUNBUFFERED: "1"`, `JHUNT_REQUIRE_TURSO: "1"` preserved).
- **Stop-and-Ask reminder**: Per `AGENTS.md`, Stage 02 Builder may apply this edit locally as part of the approved Task 7.10 Allowlist, and Stage 03 Reviewer verifies it, while `git commit` / `git push` still waits for explicit user approval.

### 5.5 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.10 entry under Phase 7 and tick `[x]` only after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.10 proof-of-failure output, changed files, test counts, and verification commands.

## 6. Hermetic Test Plan

Update 2 existing tests in `tests/test_scrapers.py` whose assertions assumed `JobsDBScraper` was in the default factory (`test_get_active_scrapers` at line 79 and `test_contract_parity_across_all_scrapers` at line 891 to pass `sources=["jobsdb", "blognone", "jobthai"]`), and add **12 new hermetic tests** (7 in `tests/test_scrapers.py`, 5 in `tests/test_cli.py`). All tests are 100% hermetic (zero network, `time.sleep` patched, credentials blanked).

**In `tests/test_scrapers.py` (7 new tests)**:

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_get_active_scrapers_supports_explicit_sources_and_rejects_unknown` | `get_active_scrapers()` defaults to `[JobThaiScraper, BlognoneScraper]` (excludes `JobsDBScraper`); `get_active_scrapers(sources=["jobthai"])` returns `[JobThaiScraper]`; `get_active_scrapers(sources="blognone,jobsdb")` returns `[BlognoneScraper, JobsDBScraper]`; unknown source raises `ValueError` | `get_active_scrapers()` currently takes no `sources` argument and always returns all 3 including `JobsDBScraper` |
| `test_is_industrial_noise_title_excludes_english_and_thai_factory_roles` | Rejects `"Mechanical Engineer"`, `"Electrical Maintenance Engineer"`, `"Process Engineer"`, `"Production Engineer (Factory)"`, `"Civil Engineer"`, `"Chemical Engineer"`, `"PLC Automation Engineer"`, `"HVAC Design Engineer"`, `"วิศวกรเครื่องกล"`, `"วิศวกรไฟฟ้าและซ่อมบำรุง"`, `"วิศวกรการผลิต"`, `"วิศวกรโยธา"`, `"วิศวกรโรงงาน"` | `is_industrial_noise_title` does not exist yet |
| `test_is_industrial_noise_title_preserves_software_and_boundary_safe_titles` | Returns `None` for `"Junior Backend Developer (Production Support)"`, `"Data Processing Engineer (Python)"`, `"Software Maintenance Engineer"`, `"DevOps & Cloud Engineer"`, `"QA Automation Engineer"`, `"Python / Odoo Backend Developer"`, `"Complicated API Developer"`, `"นักพัฒนาซอฟต์แวร์"` | `is_industrial_noise_title` does not exist yet |
| `test_jobthai_scrape_drops_industrial_noise_before_detail_fetch` | Given 1 `"Mechanical Engineer"` + 1 `"วิศวกรไฟฟ้า"` + 1 `"Junior Python Developer"`, `scrape()` returns only the Python job and invokes `_fetch_job_description` (and `time.sleep`) only once | Current `JobThaiScraper.scrape()` fetches details and returns all 3 jobs |
| `test_jobthai_pre_parse_dedupe_avoids_duplicate_detail_fetch_across_keywords` | When job ID `1547764` appears under both `"python"` and `"backend"` keywords, `_fetch_job_description` is called only once (not twice) and `jobs` contains 1 item | `jobthai.py:277` calls `_parse_job` before checking `seen_ids` |
| `test_jobthai_caps_detail_fetches_per_run_at_max_detail_fetches` | With `MAX_DETAIL_FETCHES + 5` unseen tech listings, `scrape()` returns all listings, calls `_fetch_job_description` exactly `MAX_DETAIL_FETCHES` times, and sets `description == ""` on overflow listings | `JobThaiScraper.MAX_DETAIL_FETCHES` does not exist yet |
| `test_jobthai_known_ids_do_not_consume_detail_fetch_budget` | When `known_ids` contains 3 IDs and `MAX_DETAIL_FETCHES` is patched to `2`, 3 known jobs + 2 unseen jobs still allow both unseen jobs to fetch details (total detail calls = `2`) | `JobThaiScraper` has no budget counter |

**In `tests/test_cli.py` (5 new tests)**:

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_cli_parses_sources_flag_for_run_and_alert` | `build_parser().parse_args(["run", "--all", "--sources", "jobthai"])` and `["alert", "--sources", "blognone,jobthai"]` store `args.sources` cleanly | `--sources` argument does not exist in `build_parser()` |
| `test_main_rejects_unknown_sources_with_nonzero_exit` | `main(["run", "--sources", "invalid_board"])` returns non-zero (`1`) without calling `run_full_pipeline` | `--sources` is unrecognized / not validated |
| `test_run_scrapers_forwards_explicit_sources_to_factory` | `run_scrapers({"keywords": ["python"]}, sources=["blognone"])` calls `get_active_scrapers(sources=["blognone"])` | `run_scrapers` has no `sources` parameter |
| `test_get_config_treats_blank_scraper_sources_env_as_unset` | With `SCRAPER_SOURCES=""` or `"   "`, `get_config()["sources"]` is `None`; with `SCRAPER_SOURCES="blognone, jobthai"`, it is `["blognone", "jobthai"]` | `get_config()` does not read `SCRAPER_SOURCES` |
| `test_workflow_scraper_cron_runs_jobthai_only_with_gemini_default` | `.github/workflows/scraper_cron.yml` contains `--sources jobthai` and does not hardcode `LLM_PROVIDER: anthropic` | `scraper_cron.yml:81` currently runs `main.py run --all --limit 30` without `--sources jobthai` |

**Proof of failure**: Add the 12 new tests (and update the 2 default-factory tests) first before editing `src/`, `main.py`, or `.github/workflows/scraper_cron.yml`, run `uv run python -m unittest tests.test_scrapers tests.test_cli -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **293 tests** (281 baseline + 12 new), all pass (`OK`).

2. **Scope & em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='src/scrapers/jobthai.py src/scrapers/__init__.py main.py .github/workflows/scraper_cron.yml tests/test_scrapers.py tests/test_cli.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.10-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.10 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- No `web/` files modified (so `npm run lint` / `npm run build` is not required).
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.10)

- Any Cloudflare WAF bypass for `JobsDBScraper`.
- Changes to `web/` dashboard files, `src/storage/schema.py`, or `LLM_PROVIDER` / Claude Haiku activation.
- Creating or modifying OpenBot local routines (handled outside the repo after Task 7.10 reaches `APPROVED`).

## Needs the User (after Build & Review)

1. Review `.github/workflows/scraper_cron.yml` diff (`--sources jobthai`) and explicitly approve `git commit` / `git push` once Stage 03 Review returns `APPROVED`.
2. After approval, configure the local OpenBot routine (residential IP) to run `uv run python main.py run --all --limit 20 --sources blognone` (or chosen schedule) if desired.
