# Task 7.6 Spec: Broad Entry-Level Keywords, Strict Junior Filtering (0-2 Yrs), Blueprint Rotation & Deduplication, and Skill Stats Hygiene

## 1. Metadata & References

- **Task ID**: 7.6
- **Date**: 2026-11-30
- **Baseline**: Commit `bb6c464` (clean working tree; Tasks 7.4 and 7.5 committed). Baseline hermetic test suite: 229 tests passing (`uv run python -m unittest discover tests`).
- **Scope Split**:
  - **Task 7.6 (this spec)**: Python pipeline, scrapers budget guard, seniority filtering, LLM extraction guard, Blueprint role rotation / Entry-level difficulty / tech stack cleaning / fuzzy deduplication, and Python `skill_stats` canonicalization + Senior exclusion.
  - **Task 7.7 (next task, out of scope here)**: `web/` Dashboard fixes (0% chart bug, frontend skill canonicalization, frontend blueprint dedupe, and `/analytics` Entry-level filtering).
- **Target paths for Task 7.6** (the complete allowed list):
  - New: `src/extractor/seniority.py`
  - Edit: `main.py`, `.env.example`, `state_manager.py`, `gemini_filter.py`, `src/scrapers/jobsdb.py`, `src/extractor/llm_extractor.py`, `src/generator/ideation_engine.py`, `src/generator/markdown_exporter.py`, `src/storage/schema.py`, `src/storage/db.py`, `src/storage/turso_client.py`, `tests/test_state_manager.py`, `tests/test_cli.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_storage.py`, `tests/test_scrapers.py`, `tests/test_analyzer.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` that none of the Task 7.6 target paths are git-ignored.
- **Skills**: `antislop`, `antislop-code`, `antislop-copywriting`. No `web/` UI files are modified in Task 7.6.

## 2. Goal

Focus the Python scraping, filtering, storage, skill statistics, and blueprint generation pipeline on true Entry-level / Junior (0-2 years) Thailand tech roles across broader engineering tracks while preventing duplicate blueprints, skill name fragmentation, and CI timeout overruns.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.6 must contain zero `U+2014` characters. Note that existing `main.py:141`, `.env.example:2,20`, `state_manager.py:12,32,51,102,125,168,175,184`, and `gemini_filter.py:36,131,145,150` currently contain em dashes; replace them with colons, hyphens, or periods when editing those files.
- **Cost & Dependencies**: 100% Free Tier. Zero new dependencies (Python stdlib `re`, `difflib` only). Do not touch `requirements.txt`, `requirements.lock`, `web/`, `.github/workflows/`, or `AGENTS.md`.
- **Repository invariants**:
  - Job ID prefixes (`jobsdb_`, `blognone_`, `jobthai_`) remain untouched; `_validate_job` checks only `id`, `title`, `company`, `url`.
  - Empty or whitespace environment variables count as unset (`_csv_env` / `_bool_env` in `main.py`; `(os.getenv("X") or "").strip()` elsewhere). Never import `main` or root modules from `src/` (place shared seniority logic in `src/extractor/seniority.py` and re-export from `state_manager.py`).
  - State: `filter_new_jobs` marks jobs seen BEFORE later filters run; `state.save()` runs in `finally` and after alerts; atomic temp -> `fsync` -> `os.replace` write order is preserved; failed Telegram send calls `state.unmark()`.
  - Storage: every SQL query is parameterized (`?`); writes remain idempotent (`ON CONFLICT` / `INSERT OR IGNORE`); `JHUNT_REQUIRE_TURSO=1` contract untouched; schema columns match `src/storage/schema.py` and live Turso (`generated_projects` has `role`, never `target_role`).
  - LLM (Gemini): fail open on all errors; batch extraction stays at `BATCH_SIZE = 15`; structural HTTP status / `DEADLINE_EXCEEDED` error classification untouched.
  - Tests: 100% hermetic, no network, `time.sleep` patched, `TURSO_*`, `GEMINI_*`, `TELEGRAM_*` blanked.
  - Windows & text: use `pathlib.Path` and `encoding="utf-8"`.
- **Safety**: Never run `python main.py run|alert|analyze`, `python notifier.py`, production Turso SQL writes, `gh workflow`, or `git commit` / `git push`. Any optional Turso cleanup SQL for historical Senior rows or duplicate blueprints is documented under Out of Scope / Needs the User only.

## 4. Current Behavior (Evidence)

1. **Narrow default keywords and unbounded detail-fetch risk**:
   - `main.py:45` sets `DEFAULT_KEYWORDS = "python developer,data engineer"` (and `main.py:103` repeats this 2-term fallback; `.env.example:12` mirrors it). Frontend, Full-Stack, AI/ML, DevOps, and QA Automation roles are barely covered.
   - `main.py:48-52` (`DEFAULT_TITLE_FILTER`) omits `frontend`, `front end`, `qa`, `test automation`, `sdet`, `ai`, `ml`, `machine learning`, `react`, `node`, `golang`, `mobile`, `flutter`.
   - `src/scrapers/jobsdb.py:172-186,231-268`: `limit` (150 in `main.py:84`) applies per keyword, and every unseen job triggers a 1.0 s `time.sleep(REQUEST_DELAY)` + HTTP detail request until `DETAIL_FAILURE_LIMIT = 3` trips. Expanding to 8 keywords without a per-run detail-fetch cap could exceed the 10-minute CI timeout (`.github/workflows/scraper_cron.yml:20`).
2. **Incomplete seniority exclusion and pre-filter storage leak**:
   - `state_manager.py:15-17` only excludes 6 terms (`senior`, `lead`, `principal`, `manager`, `head of`, `director`) and matches via naive substring `kw in title_lower` (`state_manager.py:220`). Terms like `sr.`, `sr `, `staff`, `architect`, `expert`, `chief`, `vp`, `avp`, `svp`, `head`, `supervisor`, `tech lead`, `team lead`, `project manager`, `ผู้จัดการ`, `หัวหน้า`, `อาวุโส`, `ผู้อำนวยการ`, `ผู้เชี่ยวชาญ` slip through, while naive substring matching on `sr`, `vp`, or `head` would falsely reject `SRE`, `MVP`/`VPN`, or `Headless CMS`.
   - `main.py:331` calls `active_storage.save_jobs(raw_jobs)` BEFORE `filter_new_jobs` / `filter_relevant_jobs` / `filter_by_seniority` / `filter_by_location` / `filter_semantically` (`main.py:337-341`). As a result, Senior/Lead/Manager/Architect and irrelevant jobs are stored in Turso, extracted by Gemini in Step 4, and aggregated into `skill_stats`.
   - `gemini_filter.py:29,37` targets `0-3 years` and only drops `5+ years`, rather than true Entry-level / Junior (`0-2 years`).
   - `src/extractor/llm_extractor.py:189-199` skips `Non-Tech` jobs before calling Gemini, but still spends Gemini quota extracting already-queued Senior-titled jobs.
3. **Blueprint duplication, hardcoded role, senior-leaning prompt, and dirty tech stacks**:
   - `main.py:246,371` hardcodes `role = target_role or StandardRole.BACKEND.value`, and `main.py:466,519` defaults `analyze --role` to `"Backend Engineer"`, so automated runs never rotate across Frontend, Full-Stack, Data, AI/ML, or DevOps.
   - `src/generator/ideation_engine.py:20-43,231-275`: `generate_project_spec` does not receive existing blueprint titles or domains, uses low `temperature=0.2`, targets generic 2-4 week Intermediate projects, and only strips trailing version numbers from `target_tech_stack` (keeping `Git` and unmerged aliases like `MS SQL Server`). Fallback archetypes (`ideation_engine.py:277-293`) only cover Backend, Data, and Frontend.
   - `main.py:259,383` passes `skip_if_saved=IdeationEngine.is_fallback(spec)`, so LLM-generated duplicates are never blocked. `src/generator/markdown_exporter.py:162-170`, `src/storage/db.py:547-553`, and `src/storage/turso_client.py:567-576` check exact `WHERE title = ?` only.
4. **Skill stats fragmentation and Senior inclusion**:
   - `src/storage/schema.py:140-180` (`canonicalize_skill_name`) does not merge `MS SQL Server` / `Microsoft SQL Server` / `MSSQL` -> `SQL Server`, or common variants (`MySQL`, `REST API`, `GraphQL`, `CI/CD`, `C#`, `.NET`, `Spring Boot`, `NestJS`, `Express`, `GitHub Actions`, `Power BI`, `BigQuery`).
   - `src/storage/db.py:387,460` and `src/storage/turso_client.py:783,834` filter only `experience_level != 'Non-Tech'`, allowing `Senior`, `Lead`, and senior-titled jobs into `skill_stats` and `ClusterAnalyzer`.

## 5. Proposed Changes

### 5.1 New `src/extractor/seniority.py`

Create a stdlib-only module (`re`, `typing`) as the single source of truth for Entry-level / Junior seniority filtering (imported by `state_manager.py`, `src/extractor/llm_extractor.py`, `src/storage/schema.py`, `src/storage/db.py`, and `src/storage/turso_client.py`):

- Define:
  ```python
  EXCLUDE_SENIORITY_EN: tuple[str, ...] = (
      "senior", "sr", "staff", "principal", "architect", "lead",
      "tech lead", "team lead", "manager", "project manager",
      "engineering manager", "director", "head of", "head",
      "chief", "cto", "cio", "vp", "avp", "svp", "supervisor",
      "expert", "mid-senior", "mid to senior",
  )
  EXCLUDE_SENIORITY_TH: tuple[str, ...] = (
      "ผู้จัดการ", "หัวหน้า", "อาวุโส", "ผู้อำนวยการ", "ผู้เชี่ยวชาญ",
  )
  EXCLUDE_SENIORITY: list[str] = list(EXCLUDE_SENIORITY_EN) + list(EXCLUDE_SENIORITY_TH)
  EXCLUDED_EXPERIENCE_LEVELS: frozenset[str] = frozenset({"non-tech", "senior", "lead"})
  ```
- Implement:
  ```python
  def is_senior_title(title: str, exclude: Optional[Sequence[str]] = None) -> Optional[str]:
  ```
  - Returns the first matched exclusion term (lowercased) if `title` indicates a senior/leadership role, or `None` if suitable for Entry-level / Junior.
  - Matching rules:
    - Empty/whitespace `title` returns `None`.
    - Non-ASCII terms (Thai): case-insensitive unanchored substring match (`term in title_lower`).
    - ASCII terms: compiled boundary regex `r"(?i)(?<![a-z0-9])" + re.escape(term) + r"(?:\.|(?![a-z0-9]))"` for `"sr"` (matches `Sr.`, `Sr `, `(Sr)`, `Sr/` while NEVER matching `SRE` or `SSR`), and `r"(?i)(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])"` for all other ASCII terms (matches `VP`, `AVP`, `SVP`, `Head`, `Head of ...`, `Lead`, `Staff`, `Architect` while NEVER matching `MVP`, `VPN`, `Headless`, `Plead`).
- Implement:
  ```python
  def is_excluded_experience_level(level: Optional[str]) -> bool:
  ```
  - Returns `True` if `(level or "").strip().lower() in EXCLUDED_EXPERIENCE_LEVELS`.

### 5.2 `state_manager.py`

- Import `EXCLUDE_SENIORITY` and `is_senior_title` from `src.extractor.seniority` (re-exporting `EXCLUDE_SENIORITY` for backwards compatibility).
- Update `filter_by_seniority(self, jobs: list[dict], exclude: list[str] = EXCLUDE_SENIORITY) -> list[dict]` to call `is_senior_title(job.get("title", ""), exclude=exclude)` instead of plain substring matching.
- Replace all em dashes (`U+2014`) in comments/docstrings in `state_manager.py` with hyphens or colons.

### 5.3 `src/scrapers/jobsdb.py`

- Add class constant `MAX_DETAIL_FETCHES = 60` (caps total detail HTTP requests + 1.0 s sleeps per `scrape()` invocation to ~90 seconds worst-case, protecting the 10-minute CI budget when 8 keywords are enabled).
- Track `self._detail_fetches = 0` reset at the start of `scrape()`.
- In `_parse_job`: only perform detail fetch when `self.fetch_details and not self._detail_breaker_open and self._detail_fetches < self.MAX_DETAIL_FETCHES`; increment `self._detail_fetches += 1` before each detail request. When the cap is reached, log once at INFO level (`"[JobsDB] Detail fetch budget reached (...); using listing teasers for the rest of this run."`) and fall back to `fallback_desc` without sleeping.

### 5.4 `main.py` and `.env.example`

- Expand `DEFAULT_KEYWORDS` in `main.py:45`:
  ```python
  DEFAULT_KEYWORDS = (
      "software engineer,backend developer,frontend developer,"
      "full stack developer,data engineer,ai engineer,devops engineer,qa automation"
  )
  ```
  Update `main.py:103` fallback to `config.get("keywords") or _csv_env("SEARCH_KEYWORDS", DEFAULT_KEYWORDS)` and update `.env.example:12` to match.
- Expand `DEFAULT_TITLE_FILTER` in `main.py:48-52` (and `.env.example:17`) to add `frontend,front end,qa,quality assurance,test automation,sdet,ai,ml,machine learning,react,node,golang,mobile,flutter`.
- Define `ROTATION_ROLES` in `main.py`:
  ```python
  ROTATION_ROLES = (
      StandardRole.BACKEND.value,
      StandardRole.FRONTEND.value,
      StandardRole.FULLSTACK.value,
      StandardRole.DATA_ENGINEER.value,
      StandardRole.AI_ML.value,
      StandardRole.DEVOPS_CLOUD.value,
  )
  ```
- Add helper `select_next_role(storage: Any, explicit_role: Optional[str] = None) -> str`:
  - If `explicit_role` is non-empty after `.strip()`, return it.
  - Otherwise fetch recent blueprints via `storage.get_generated_projects(limit=200)` (if available), count saved blueprints per role in `ROTATION_ROLES` (case-insensitive trimmed match), and return the role with the minimum count (breaking ties by `ROTATION_ROLES` order).
- Fix pipeline order in `run_full_pipeline` (`main.py:313-399`) to match `AGENTS.md` invariants:
  1. Scrape `raw_jobs`.
  2. Filter BEFORE storage:
     - `new_jobs = state.filter_new_jobs(raw_jobs)` (marks seen first, preserving invariant).
     - `relevant_jobs = state.filter_relevant_jobs(new_jobs, config["title_filter"])`
     - `junior_jobs = state.filter_by_seniority(relevant_jobs)`
     - `local_jobs = state.filter_by_location(junior_jobs)`
     - `final_jobs = filter_semantically(local_jobs, config)` (fail-open).
  3. Parse salaries on `final_jobs` (Step 1.5 logic).
  4. Notify `final_jobs` via Telegram if notifier is active (calling `state.unmark()` on failure), then `state.save()`.
  5. Store ONLY `final_jobs`: `stored_count = active_storage.save_jobs(final_jobs)`.
  6. Extract skills via `process_unprocessed_jobs(...)` and call `refresh_skill_stats()`.
  7. Select role via `role = select_next_role(active_storage, explicit_role=target_role)`.
  8. Fetch existing blueprints (`existing_projects = active_storage.get_generated_projects(limit=200)` if available) to collect `existing_titles` and `existing_domains`, pass them into `engine.generate_project_spec(...)`, and call `exporter.export(spec=spec, target_role=role, skip_if_saved=True)` (enforcing dedupe for BOTH LLM and fallback!).
- Apply the same `select_next_role`, `existing_titles`/`existing_domains`, and `skip_if_saved=True` logic in `run_analyze_pipeline` (`main.py:245-265`), and change `analyze_parser.add_argument("--role", type=str, default=None, ...)` (`main.py:466,519`) so `python main.py analyze` without `--role` rotates roles automatically.
- Remove em dashes in `main.py` and `.env.example`.

### 5.5 `gemini_filter.py` and `src/extractor/llm_extractor.py`

- **`gemini_filter.py`**:
  - Update `PROMPT_HEADER` to focus on true Entry-level / Junior software engineers (`0-2 years`), keep Backend, Frontend, Full-Stack, Data, AI/ML, DevOps, and QA Automation engineering roles, and drop Mid/Senior/Lead/Staff/Principal/Architect/Manager roles or explicit `3+ years` experience demands.
  - Replace all em dashes (`U+2014`) in `gemini_filter.py` with colons or hyphens.
- **`src/extractor/llm_extractor.py`**:
  - Update `EXTRACTION_SYSTEM_INSTRUCTION` experience levels (`Entry` 0-1 yrs / New Grad, `Junior` 1-2 yrs, `Mid` 3-4 yrs, `Senior` 5+ yrs, `Lead` Staff/Principal/Team Lead/Architect/Manager, `Unknown`).
  - In `process_unprocessed_jobs` (`llm_extractor.py:189-199`): check `is_senior_title(job.get("title", ""))` alongside `is_tech_job(job)`. If a queued job has a senior title, skip sending it to Gemini and persist `ExtractedJob(job_title=title, company=company, experience_level="Senior")` (empty skills) so it drains from the queue without spending free-tier quota or polluting `skill_stats`.

### 5.6 `src/generator/ideation_engine.py`

- Add `clean_target_tech_stack(stack: List[str]) -> List[str]`:
  - Uses `canonicalize_skill_name` from `src.storage.schema` to strip version numbers (`Python 3.12` -> `Python`, `PostgreSQL 16` -> `PostgreSQL`, `FastAPI v0.110.0` -> `FastAPI`) and merge aliases (`MS SQL Server` / `Microsoft SQL Server` -> `SQL Server`, etc.).
  - Filters out baseline noise tools: `BASELINE_NOISE_TOOLS = frozenset({"git", "github", "gitlab", "vs code", "vscode", "bash", "postman", "jira"})`.
  - Deduplicates case-insensitively while preserving order.
- Update `IDEATION_SYSTEM_INSTRUCTION`:
  - Target **Entry-level / Junior software engineers (0-2 years)** in Thailand, buildable solo on a laptop in **1 to 2 weeks**.
  - Set `difficulty` to `"Beginner"` or `"Junior"` (or `"Entry-Level"`), never `"Senior"` or `"Advanced"`.
  - Preserve all existing architecture guardrail keywords asserted by `tests/test_generator.py:345-367` (`422`, `5xx`/`503`, `409`, `autonomous`/`independent transaction`, `asyncio.gather`, `pytest-xdist`, `interleaving`, `version`).
  - Instruct the model not to repeat any existing title or business domain provided in the prompt, and to diversify across Thailand industries (e-commerce, clinic booking, edtech, BTS/MRT transit, SME inventory, restaurant POS, condo management, HR leave, agrotech, logistics).
- Update `IdeationEngine.generate_project_spec`:
  - Add optional backwards-compatible parameters `existing_titles: Optional[List[str]] = None` and `existing_domains: Optional[List[str]] = None`.
  - Set `temperature=0.7` (up from `0.2`).
  - Append a bounded exclusion block (up to 30 recent titles and 15 unique domains) to `user_prompt` when provided.
  - Apply `clean_target_tech_stack(spec.target_tech_stack)` to the returned spec.
- Add 3 new Entry-level / Junior fallback archetypes (`_FULLSTACK_FALLBACK`, `_AI_ML_FALLBACK`, `_DEVOPS_FALLBACK`) alongside the existing `_BACKEND_FALLBACK`, `_DATA_FALLBACK`, `_FRONTEND_FALLBACK` (keeping the original 3 titles intact so `tests/test_generator.py` stays green), update `FALLBACK_TITLES` to include all 6, and route all 6 roles in `_build_fallback_spec`.

### 5.7 `src/generator/markdown_exporter.py`

- Add pure stdlib helpers (`re`, `difflib.SequenceMatcher`):
  ```python
  def normalize_blueprint_title(title: str) -> str
  def is_duplicate_blueprint_title(
      candidate: str,
      existing_titles: Iterable[str],
      threshold: float = 0.82,
  ) -> bool
  ```
  - `normalize_blueprint_title`: lowercase, replace non-alphanumeric punctuation/hyphens with spaces, drop common filler words (`a`, `an`, `the`, `for`, `with`, `in`, `of`, `and`, `system`, `service`, `platform`, `app`, `application`, `thailand`), collapse spaces.
  - `is_duplicate_blueprint_title`: returns `True` if normalized strings match exactly, or `SequenceMatcher(None, norm_a, norm_b).ratio() >= threshold`, or (when both have at least 2 tokens) token Jaccard similarity `>= 0.75`.
- Update `MarkdownExporter.is_saved(self, title: str) -> bool`:
  - Keep existing exact lookups (`has_generated_project`, `has_blueprint`).
  - Also fetch recent saved titles via `get_generated_projects(limit=200)` from `self.storage` / `self.db` / `self.turso` (guarding with `hasattr` and handling mock/empty return values safely) and return `True` if `is_duplicate_blueprint_title(title, saved_titles)` is `True`.

### 5.8 `src/storage/schema.py`, `src/storage/db.py`, and `src/storage/turso_client.py`

- **`src/storage/schema.py`**:
  - Expand `KNOWN_DBS` to include `"sql server"` and `"bigquery"`.
  - Expand `canonicalize_skill_name(raw: str) -> str` to normalize:
    - `"ms sql"`, `"ms sql server"`, `"mssql"`, `"microsoft sql server"`, `"sql server"` -> `"SQL Server"`
    - `"mysql"`, `"my sql"` -> `"MySQL"`
    - `"nosql"`, `"no sql"` -> `"NoSQL"`
    - `"rest"`, `"rest api"`, `"restful"`, `"restful api"` -> `"REST API"`
    - `"graphql"` -> `"GraphQL"`
    - `"ci/cd"`, `"cicd"`, `"ci cd"` -> `"CI/CD"`
    - `"csharp"`, `"c#"` -> `"C#"`
    - `"dotnet"`, `".net"`, `".net core"`, `"asp.net"`, `"asp.net core"` -> `".NET"`
    - `"springboot"`, `"spring boot"` -> `"Spring Boot"`
    - `"nestjs"`, `"nest.js"` -> `"NestJS"`
    - `"expressjs"`, `"express.js"`, `"express"` -> `"Express"`
    - `"github actions"` -> `"GitHub Actions"`
    - `"powerbi"`, `"power bi"` -> `"Power BI"`
    - `"bigquery"`, `"google bigquery"` -> `"BigQuery"`
  - In `aggregate_skill_stats(records)`: skip any record where `is_excluded_experience_level(row.get("experience_level"))` is `True` OR `is_senior_title(str(row.get("title") or ""))` is not `None`.
- **`src/storage/db.py` & `src/storage/turso_client.py`**:
  - In `refresh_skill_stats()`: select `j.title` and `s.experience_level` alongside existing columns, and update the SQL `WHERE` clause to:
    ```sql
    WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))
    ```
  - In `get_all_extracted_skills()`: update SQL `WHERE` clause to the same exclusion and filter out any row whose `job_title` matches `is_senior_title(job.job_title)` so `ClusterAnalyzer` and co-occurrence counts reflect Entry-level / Junior jobs only.
- Update fixture `experience_level` values in `tests/test_storage.py:1414,1425,1523,1534` from `"Senior"` to `"Junior"` where those existing tests are testing THB/USD salary math and `min_salary_count >= 5` thresholds (not seniority).
- Update fixture `j2` in `tests/test_analyzer.py:124,131,133` (`TestClusterAnalyzer._seed_data`) from `"Senior Go Developer"` / `experience_level="Senior"` to `"Junior Go Developer"` / `experience_level="Junior"` so `test_generate_market_report` continues testing market report aggregation across 3 Junior/Entry-accessible jobs without being filtered out by the new Senior exclusion in `get_all_extracted_skills()`.

### 5.9 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.6 entry under Phase 7 and tick only after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record proof-of-failure output, changed files, test count, and verification commands.

## 6. Hermetic Test Plan

All tests are 100% hermetic (no network, no real Turso/Gemini/Telegram, `time.sleep` mocked, `TURSO_*`/`GEMINI_*`/`TELEGRAM_*` blanked).

| File | New Test Name | Asserts | Fails on current code because |
|---|---|---|---|
| `tests/test_state_manager.py` | `test_filter_by_seniority_excludes_expanded_english_and_thai_terms` | Drops `Sr. Python Dev`, `Staff Engineer`, `Solutions Architect`, `Tech Lead`, `VP of Engineering`, `Head of Data`, `Project Manager`, `Supervisor`, `หัวหน้าทีมพัฒนา`, `ผู้จัดการฝ่ายไอที`, `โปรแกรมเมอร์อาวุโส` | `EXCLUDE_SENIORITY` only has 6 English terms |
| `tests/test_state_manager.py` | `test_filter_by_seniority_respects_word_boundaries_for_abbreviations` | Keeps `SRE Engineer`, `Headless CMS Developer`, `MVP Developer`, `VPN Network Engineer`, `Junior Python Developer`, `New Grad Software Engineer` | Naive substring matching would break short abbreviations and `head` |
| `tests/test_state_manager.py` | `test_is_senior_title_handles_empty_and_mixed_case` | Empty string returns `None`; `SR. DEV` returns matched term | `is_senior_title` does not exist yet |
| `tests/test_scrapers.py` | `test_jobsdb_caps_detail_fetches_per_run_and_falls_back_to_teaser` | With > `MAX_DETAIL_FETCHES` unseen jobs, detail fetches stop at `MAX_DETAIL_FETCHES` and remaining jobs use teaser fallback without extra sleeps | `JobsDBScraper` has no `MAX_DETAIL_FETCHES` cap |
| `tests/test_cli.py` | `test_default_keywords_cover_broad_entry_level_tech_roles` | `DEFAULT_KEYWORDS` includes backend, frontend, full stack, data, ai, devops, and qa terms (at least 7 terms) | `DEFAULT_KEYWORDS` has only 2 terms |
| `tests/test_cli.py` | `test_run_full_pipeline_filters_senior_and_irrelevant_jobs_before_storage` | Given Senior Python Dev + Sales Rep + Junior Python Dev, all 3 are marked seen, but ONLY Junior Python Dev is passed to `save_jobs()` | `main.py:331` saves unfiltered `raw_jobs` before filtering |
| `tests/test_cli.py` | `test_select_next_role_rotates_least_covered_role` | Rotates across all 6 `ROTATION_ROLES` by lowest saved count; explicit `--role` overrides rotation | `select_next_role` does not exist; `main.py` hardcodes Backend |
| `tests/test_cli.py` | `test_run_full_pipeline_passes_existing_blueprints_and_skips_duplicate_llm_export` | Passes `existing_titles`/`existing_domains` to `IdeationEngine`, calls `export(..., skip_if_saved=True)` even for non-fallback LLM specs, and skips `send_market_brief` when export returns `None` | `main.py:383` passes `skip_if_saved=IdeationEngine.is_fallback(spec)` |
| `tests/test_extractor.py` | `test_process_unprocessed_jobs_skips_senior_titles_without_calling_gemini` | Queued `"Senior Backend Engineer"` is marked `experience_level="Senior"` with `extract_batch` not called for it | `process_unprocessed_jobs` only skips `Non-Tech` |
| `tests/test_extractor.py` | `test_gemini_filter_prompt_targets_entry_level_0_to_2_years` | `gemini_filter.PROMPT_HEADER` contains `0-2` and `3+` and zero em dashes | `PROMPT_HEADER` says `0-3 years`, `5+ years`, and has an em dash |
| `tests/test_generator.py` | `test_clean_target_tech_stack_canonicalizes_aliases_and_removes_baseline_tools` | Cleans `["Python 3.12", "MS SQL Server", "Microsoft SQL Server", "Git", "PostgreSQL 16", "Docker"]` -> `["Python", "SQL Server", "PostgreSQL", "Docker"]` | `clean_target_tech_stack` does not exist; `Git` and SQL Server aliases remain |
| `tests/test_generator.py` | `test_ideation_engine_includes_existing_titles_and_domains_and_uses_diverse_temperature` | Prompt includes passed `existing_titles`/`existing_domains`; `config.temperature >= 0.6`; system instruction targets 0-2 years / Junior | `generate_project_spec` does not accept `existing_titles`/`existing_domains` and uses `temperature=0.2` |
| `tests/test_generator.py` | `test_fallback_archetypes_cover_all_six_rotation_roles` | Offline engine returns 6 distinct titles for Backend, Frontend, Fullstack, Data, AI/ML, and DevOps, all in `FALLBACK_TITLES` | Fullstack, AI/ML, and DevOps all fall back to Backend PromptPay today |
| `tests/test_generator.py` | `test_is_duplicate_blueprint_title_catches_normalized_and_fuzzy_variants` | Matches punctuation/case/filler variants (`"PromptPay Webhook Processor"` vs `"The PromptPay Webhook Processor System"`) and rejects distinct titles | `is_duplicate_blueprint_title` does not exist |
| `tests/test_generator.py` | `test_export_skips_fuzzy_duplicate_llm_blueprint_when_skip_if_saved_true` | Saving `"Thai Clinic Appointment Queue"` then exporting `"Thai Clinic Appointment Queue System"` with `skip_if_saved=True` returns `None` and leaves 1 DB row | `is_saved` checks exact `WHERE title = ?` only |
| `tests/test_storage.py` | `test_canonicalize_skill_name_merges_sql_server_and_common_aliases` | Merges `MS SQL Server` / `Microsoft SQL Server` / `MSSQL` / `SQL Server` -> `SQL Server`, `RESTful API` -> `REST API`, `.NET Core` -> `.NET`, `PowerBI` -> `Power BI` | `canonicalize_skill_name` returns unmerged variants today |
| `tests/test_storage.py` | `test_refresh_skill_stats_excludes_senior_lead_and_senior_titled_jobs` | Excludes `Senior`, `Lead`, `Non-Tech`, and senior-titled (`"Tech Lead"`, `"Senior Python Dev"`) jobs from `skill_stats`; keeps `Entry`, `Junior`, and non-senior `Unknown` | `refresh_skill_stats` only filters `!= 'Non-Tech'` |
| `tests/test_storage.py` | `test_get_all_extracted_skills_excludes_senior_and_lead_jobs` | `get_all_extracted_skills` omits `Senior`, `Lead`, `Non-Tech`, and senior-titled jobs | `get_all_extracted_skills` only filters `!= 'Non-Tech'` |

**Proof of failure**: Add the new tests first (before editing production code), run `uv run python -m unittest discover tests -v`, and paste the failing test output into `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','SEARCH_KEYWORDS','TITLE_FILTER','GEMINI_ENABLED'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **247 tests** (229 baseline + 18 new), all pass (`OK`).

2. **Scope & em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='src/extractor/seniority.py main.py .env.example state_manager.py gemini_filter.py src/scrapers/jobsdb.py src/extractor/llm_extractor.py src/generator/ideation_engine.py src/generator/markdown_exporter.py src/storage/schema.py src/storage/db.py src/storage/turso_client.py tests/test_state_manager.py tests/test_cli.py tests/test_extractor.py tests/test_generator.py tests/test_storage.py tests/test_scrapers.py tests/test_analyzer.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.6-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.6 target paths + bookkeeping/spec files appear in `git diff --stat` and `git status --porcelain --untracked-files=all`.
- Zero `web/` or `.github/workflows/` files modified.
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.6)

- **`web/` Dashboard (deferred to Task 7.7)**: fixing the 0% chart bug, frontend skill canonicalization, frontend blueprint deduplication, and `/analytics` Entry-level filtering.
- **Production Turso historical cleanup SQL**: cleaning already-stored Senior jobs or duplicate blueprints in live Turso is NOT executed by Builder. See Needs the User below.
- **`.github/workflows/scraper_cron.yml`**: do not modify CI workflow files; note that GitHub secret `SEARCH_KEYWORDS` (if currently set in repository secrets) will override `DEFAULT_KEYWORDS` until updated or cleared by the user.

## Needs the User (after Build & Review, optional human-run actions)

1. **Check GitHub Actions secret `SEARCH_KEYWORDS` / `TITLE_FILTER`**: if `SEARCH_KEYWORDS` is still set to `"python developer,data engineer"` in GitHub Secrets, clear or update it so CI uses the new 8-keyword `DEFAULT_KEYWORDS`.
2. **Optional human-run Turso inspection & cleanup** (run read-only pre-checks first; stop if unexpected counts appear):
   ```sql
   -- Read-only pre-check 1: inspect duplicate blueprint titles
   SELECT LOWER(TRIM(title)) AS norm_title, COUNT(*) AS cnt
   FROM generated_projects
   GROUP BY LOWER(TRIM(title))
   HAVING cnt > 1;

   -- Read-only pre-check 2: count Senior / Lead rows in skills_extracted
   SELECT experience_level, COUNT(*) AS cnt
   FROM skills_extracted
   GROUP BY experience_level;
   ```
   (Note: once Task 7.6 is deployed, the next CI run's `refresh_skill_stats()` will automatically rebuild `skill_stats` excluding `Senior`/`Lead`/`Non-Tech` and senior-titled jobs without needing manual SQL writes on `skill_stats`.)
3. **Approve `git commit` and `git push`** after Stage 03 Review reaches `APPROVED`.
