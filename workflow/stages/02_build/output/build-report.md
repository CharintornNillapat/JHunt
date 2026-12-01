# Build Report: Task 7.10 - JobThaiScraper Hygiene, `--sources` CLI Flag, JobsDB Default Disable & CI/Local Source Split

## Summary
- **Task ID**: 7.10
- **Status**: BUILT
- **Spec**: `workflow/stages/01_spec/output/task-7.10-spec.md`
- **Target**: Harden `JobThaiScraper` with boundary-safe industrial-engineering noise filtering (with software rescue), pre-parse ID deduplication, and `MAX_DETAIL_FETCHES = 60` detail-fetch cap; remove `JobsDBScraper` from default active scrapers while keeping it opt-in via `--sources jobsdb`; add validated `--sources` CLI routing and `SCRAPER_SOURCES` env configuration in `main.py`; update `.github/workflows/scraper_cron.yml` to run `--sources jobthai` with default Gemini extraction.

---

## 1. Deliverables & Modified Files (Strict 8-File Allowlist)

### 1.1 `src/scrapers/jobthai.py` (Edited)
- Added `INDUSTRIAL_NOISE_EN`, `INDUSTRIAL_NOISE_TH`, `TECH_RESCUE_EN`, `TECH_RESCUE_TH`, compiled ASCII boundary regexes (`(?<![a-z0-9])<term>(?![a-z0-9])`), and `is_industrial_noise_title()` prioritizing tech rescue before factory/industrial role filtering.
- Added `JobThaiScraper.MAX_DETAIL_FETCHES = 60`, per-run `_detail_fetches` / `_detail_budget_logged` reset in `scrape()`, and `@staticmethod _normalize_id()`.
- Updated `scrape()` loop to perform pre-parse `_normalize_id()` deduplication and pre-parse `is_industrial_noise_title()` drops (marking `seen_ids` without sleeping, fetching details, or consuming `limit` / detail budget).
- Updated `_parse_job()` so `known_ids` skip `time.sleep` and `_fetch_job_description` without consuming `MAX_DETAIL_FETCHES`, while unseen overflow items beyond `MAX_DETAIL_FETCHES` return `description=""` cleanly.

### 1.2 `src/scrapers/__init__.py` (Edited)
- Added `SCRAPER_REGISTRY`, `DEFAULT_SOURCES = ("jobthai", "blognone")`, and `parse_sources()` (treats `None` or blank/whitespace strings as `None`, normalizes and deduplicates in order, raises `ValueError` on unknown source names).
- Updated `get_active_scrapers(sources=None)` to default to `DEFAULT_SOURCES` while allowing explicit selection including `--sources jobsdb`.

### 1.3 `main.py` (Edited)
- Added `SCRAPER_SOURCES` support in `get_config()` via `parse_sources(os.getenv("SCRAPER_SOURCES"))`.
- Added `sources` forwarding across `run_scrapers()`, `run_alert_pipeline()`, and `run_full_pipeline()` (calling zero-arg `get_active_scrapers()` when no source override is configured).
- Added `--sources` flag to `run` and `alert` subparsers in `build_parser()` and validated CLI/env sources inside `main()` so invalid source names fail fast with exit code `1` before any scraper or storage runs.

### 1.4 `.github/workflows/scraper_cron.yml` (Edited)
- Updated Step 6 (`Run JHunt pipeline`, line 81) command to `uv run python main.py run --all --limit 30 --sources jobthai`, preserving `LLM_PROVIDER=gemini` default and all existing env vars.

### 1.5 Tests & Bookkeeping
- Updated `test_get_active_scrapers` and `test_contract_parity_across_all_scrapers` in `tests/test_scrapers.py`, and added 7 hermetic tests covering `get_active_scrapers(sources=...)`, `is_industrial_noise_title()`, pre-parse noise drop, pre-parse keyword deduplication, `MAX_DETAIL_FETCHES`, and `known_ids` budget exemption.
- Added 5 hermetic tests (`TestTask710CLISources`) in `tests/test_cli.py` covering `--sources` parsing, invalid `--sources` exit `1`, `run_scrapers` forwarding, blank `SCRAPER_SOURCES` unset behavior, and `scraper_cron.yml` verification.
- Updated `docs/contexts/task-ledger.md` with Task 7.10 under Phase 7 and wrote this build report.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_scrapers tests.test_cli -v` after updating/adding the Task 7.10 tests and before editing `src/`, `main.py`, or `.github/workflows/scraper_cron.yml`:

```text
ERROR: test_contract_parity_across_all_scrapers (tests.test_scrapers.TestContractParityAndZeroNetwork.test_contract_parity_across_all_scrapers)
ERROR: test_is_industrial_noise_title_excludes_english_and_thai_factory_roles (tests.test_scrapers.TestJobThaiScraper.test_is_industrial_noise_title_excludes_english_and_thai_factory_roles)
ERROR: test_is_industrial_noise_title_preserves_software_and_boundary_safe_titles (tests.test_scrapers.TestJobThaiScraper.test_is_industrial_noise_title_preserves_software_and_boundary_safe_titles)
ERROR: test_jobthai_known_ids_do_not_consume_detail_fetch_budget (tests.test_scrapers.TestJobThaiScraper.test_jobthai_known_ids_do_not_consume_detail_fetch_budget)
ERROR: test_cli_parses_sources_flag_for_run_and_alert (tests.test_cli.TestTask710CLISources.test_cli_parses_sources_flag_for_run_and_alert)
ERROR: test_get_config_treats_blank_scraper_sources_env_as_unset (tests.test_cli.TestTask710CLISources.test_get_config_treats_blank_scraper_sources_env_as_unset)
ERROR: test_main_rejects_unknown_sources_with_nonzero_exit (tests.test_cli.TestTask710CLISources.test_main_rejects_unknown_sources_with_nonzero_exit)
ERROR: test_run_scrapers_forwards_explicit_sources_to_factory (tests.test_cli.TestTask710CLISources.test_run_scrapers_forwards_explicit_sources_to_factory)
FAIL: test_jobthai_caps_detail_fetches_per_run_at_max_detail_fetches (tests.test_scrapers.TestJobThaiScraper.test_jobthai_caps_detail_fetches_per_run_at_max_detail_fetches)
FAIL: test_jobthai_pre_parse_dedupe_avoids_duplicate_detail_fetch_across_keywords (tests.test_scrapers.TestJobThaiScraper.test_jobthai_pre_parse_dedupe_avoids_duplicate_detail_fetch_across_keywords)
FAIL: test_jobthai_scrape_drops_industrial_noise_before_detail_fetch (tests.test_scrapers.TestJobThaiScraper.test_jobthai_scrape_drops_industrial_noise_before_detail_fetch)
FAIL: test_get_active_scrapers (tests.test_scrapers.TestScrapersFactory.test_get_active_scrapers)
FAIL: test_get_active_scrapers_supports_explicit_sources_and_rejects_unknown (tests.test_scrapers.TestScrapersFactory.test_get_active_scrapers_supports_explicit_sources_and_rejects_unknown)
FAIL: test_workflow_scraper_cron_runs_jobthai_only_with_gemini_default (tests.test_cli.TestTask710CLISources.test_workflow_scraper_cron_runs_jobthai_only_with_gemini_default)
Ran 70 tests in 7.733s
FAILED (failures=6, errors=8)
```

---

## 3. Verification Results

- **Full Python Hermetic Test Suite** (`TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES` unset; zero network):
  - `uv run python -m unittest discover tests`: **293/293 tests passed** (`OK`).
  - `uv run python -m unittest tests.test_scrapers tests.test_cli -v`: **70/70 tests passed** (`OK`).
- **Hygiene & Scope Checks**:
  - `U+2014` em-dash count across all 8 modified files plus `workflow/stages/01_spec/output/task-7.10-spec.md`: **0**.
  - `git status --porcelain --untracked-files=all`: contains strictly the 8 allowlisted files plus `workflow/stages/01_spec/output/task-7.10-spec.md`.
  - No `web/` files modified (so `npm run lint` / `npm run build` not required).

## 4. Not Verified (Out of Scope / Environment Boundaries)
- Live network scraping against JobThai / Blognone endpoints, live production pipeline execution (`python main.py run`), live Turso writes, and GitHub Actions workflow execution (`git commit` / `git push` on `.github/workflows/scraper_cron.yml` awaits Stage 03 Review `APPROVED` and explicit user approval).
