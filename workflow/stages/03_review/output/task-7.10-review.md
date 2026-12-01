# Task 7.10 Review Report: JobThaiScraper Hygiene, `--sources` CLI Flag, JobsDB Default Disable & CI/Local Source Split

- **Task ID**: 7.10
- **Date**: 2026-12-01
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - Modified: `src/scrapers/jobthai.py`, `src/scrapers/__init__.py`, `main.py`, `.github/workflows/scraper_cron.yml`, `tests/test_scrapers.py`, `tests/test_cli.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.10 hardens `JobThaiScraper` with a 2-layer industrial-engineering noise filter (`is_industrial_noise_title` with EN/TH Tech Rescue Guard), pre-parse ID deduplication and noise filtering before `_parse_job` (avoiding wasted sleeps and detail fetches), and a per-run `MAX_DETAIL_FETCHES = 60` cap while preserving `known_ids` behavior. It adds `SCRAPER_REGISTRY`, `DEFAULT_SOURCES = ("jobthai", "blognone")` (excluding Cloudflare-WAF-blocked `jobsdb` from default runs without any WAF bypass while keeping `--sources jobsdb` opt-in), and `parse_sources()` validation in `src/scrapers/__init__.py`; wires `--sources` and blank-safe `SCRAPER_SOURCES` into `main.py`; and updates `.github/workflows/scraper_cron.yml` Step 6 to pass `--sources jobthai` while keeping `LLM_PROVIDER=gemini` and secrets untouched. All independent verification gates pass with zero blocking issues.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` on all Task 7.10 target and bookkeeping paths (`src/scrapers/jobthai.py`, `src/scrapers/__init__.py`, `main.py`, `.github/workflows/scraper_cron.yml`, `tests/test_scrapers.py`, `tests/test_cli.py`, `docs/contexts/task-ledger.md`).
- Every path returned exit code `1` (none git-ignored).

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` show strictly the 8 allowlisted files plus `workflow/stages/01_spec/output/task-7.10-spec.md`.
- Zero changes to `web/`, `requirements.txt`, `requirements.lock`, `src/storage/schema.py`, or `AGENTS.md`.

### Deliverable, Security & Invariant Checks
- **`src/scrapers/jobthai.py:23-163,212,218-219,311-372,402-403,445-462`**:
  - Implements 2-layer `is_industrial_noise_title(title)`: checks `TECH_RESCUE_EN` (ASCII boundary regexes `(?<![a-z0-9])<term>(?![a-z0-9])`) and `TECH_RESCUE_TH` first so software/data/DevOps/Production Support/Data Processing/Odoo roles are never dropped, then checks `INDUSTRIAL_NOISE_EN` (boundary regexes so `plc` never matches `replace` and `process` never matches `processing`) and `INDUSTRIAL_NOISE_TH`.
  - `_normalize_id()` produces canonical `jobthai_{id}` keys; `scrape()` runs pre-parse ID dedupe and pre-parse noise drop BEFORE `_parse_job()` so dropped/duplicate items never sleep, fetch details, or consume budget.
  - `MAX_DETAIL_FETCHES = 60` resets `self._detail_fetches = 0` and `self._detail_budget_logged = False` on every `scrape()`; `known_ids` skips detail fetch and sleep without dropping the `RawJob` or consuming detail budget.
- **`src/scrapers/__init__.py:13-80`**:
  - Defines `SCRAPER_REGISTRY`, `DEFAULT_SOURCES = ("jobthai", "blognone")`, and `parse_sources()` (empty/whitespace -> `None`, deduplicates preserving order, raises `ValueError` on unknown source).
  - Excludes `jobsdb` from default runs without attempting any WAF bypass while allowing explicit opt-in via `--sources jobsdb`.
- **`main.py`**:
  - Reads `SCRAPER_SOURCES` via `parse_sources(os.getenv("SCRAPER_SOURCES"))` (blank/whitespace -> `None`).
  - Adds `--sources` to both `run` and `alert` subparsers; validates CLI/env sources inside `main()` before running scrapers/storage (invalid sources fail fast with exit code `1`); preserves zero-arg `get_active_scrapers()` default call when `effective_sources is None`.
- **`.github/workflows/scraper_cron.yml:81`**:
  - Appends only `--sources jobthai` to `uv run python main.py run --all --limit 30 --sources jobthai`. Keeps `LLM_PROVIDER=gemini` default and leaves all secrets/Anthropic config untouched.
- **`docs/contexts/task-ledger.md:156`**: Task 7.10 recorded and ticked under Phase 7.

### Root Cause & Test Validity (`tests/test_scrapers.py`, `tests/test_cli.py`)
All 12 new/updated hermetic tests patch `time.sleep` and HTTP/factory calls, blank credentials and `SCRAPER_SOURCES`, make zero network calls, and fail on pre-Task-7.10 code:
- `tests/test_scrapers.py:78-108,850-992` (7 new tests + updated `test_get_active_scrapers` / `test_contract_parity_across_all_scrapers`): depend on `src/scrapers/__init__.py:13-70` and `src/scrapers/jobthai.py:23-163,212,311-372,445-462`.
- `tests/test_cli.py:596-657` (`TestTask710CLISources`, 5 tests): depend on `main.py` (`--sources`, `SCRAPER_SOURCES`, `run_scrapers` forwarding, `main()` validation) and `.github/workflows/scraper_cron.yml:81`.

---

## 3. Verification & Quality Gates

### Python Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, and `SCRAPER_SOURCES` before execution.
- `uv run python -m unittest tests.test_scrapers tests.test_cli -v`: **70 / 70 passed** (`OK`).
- `uv run python -m unittest discover tests`: **293 / 293 passed** in `21.208s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Not applicable (zero `web/` files modified in Task 7.10).

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 9 Task 7.10 modified/spec files (`src/scrapers/jobthai.py`, `src/scrapers/__init__.py`, `main.py`, `.github/workflows/scraper_cron.yml`, `tests/test_scrapers.py`, `tests/test_cli.py`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`, `workflow/stages/01_spec/output/task-7.10-spec.md`) and this review report.

---

## 4. What Was NOT Verified

- Live network scraping against JobThai/Blognone endpoints, live production pipeline runs (`python main.py run`), live Turso writes, and GitHub Actions workflow execution (`.github/workflows/scraper_cron.yml` commit/push awaits explicit user approval per `AGENTS.md`).

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, Task 7.10 spec requirements, 8-file scope check, no-WAF-bypass boundary, and repo invariants passed with zero blocking defects.

---

## 6. Rule Candidates

None
