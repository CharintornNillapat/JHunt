# Task 7.6 Review Report: Broad Entry-Level Keywords, Strict Junior Filtering (0-2 Yrs), Blueprint Rotation & Deduplication, and Skill Stats Hygiene

- **Task ID**: 7.6
- **Date**: 2026-11-30
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - New: `src/extractor/seniority.py`
  - Modified: `main.py`, `.env.example`, `state_manager.py`, `gemini_filter.py`, `src/scrapers/jobsdb.py`, `src/extractor/llm_extractor.py`, `src/generator/ideation_engine.py`, `src/generator/markdown_exporter.py`, `src/storage/schema.py`, `src/storage/db.py`, `src/storage/turso_client.py`, `tests/test_state_manager.py`, `tests/test_cli.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_storage.py`, `tests/test_scrapers.py`, `tests/test_analyzer.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.6 broadens default search keywords and title filters across 8 Entry-level / Junior Thailand engineering tracks, introduces a shared word-boundary seniority filter (`src/extractor/seniority.py`), caps JobsDB detail fetches at `MAX_DETAIL_FETCHES = 60`, enforces filtering before `save_jobs()` in `main.py`, rotates portfolio blueprints across 6 engineering roles with Entry/Junior difficulty, prompt diversity (`temperature=0.7`, `existing_titles`/`existing_domains`), tech stack cleaning, and fuzzy title deduplication, and excludes Senior/Lead/senior-titled jobs while canonicalizing skill aliases in `skill_stats` and `get_all_extracted_skills()`. All independent verification gates pass with zero blocking issues.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` across all Task 7.6 target and bookkeeping paths.
- Every path returned exit code `1` (none git-ignored).

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` contain only the exact allowed Task 7.6 target paths, bookkeeping files (`docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`), and `workflow/stages/01_spec/output/task-7.6-spec.md`.
- Zero `web/` or `.github/workflows/` files modified; zero new dependencies added.

### Deliverable & Invariant Checks
- **`src/extractor/seniority.py:1-66`**: Stdlib-only (`re`, `typing`), zero imports from `main` or root modules. Uses compiled word-boundary regexes for ASCII terms (including `sr` matching `Sr.`/`Sr ` without matching `SRE`/`SSR`, and `vp`/`head`/`lead`/`staff`/`architect` without matching `MVP`/`VPN`/`Headless`) and case-insensitive substring matching for Thai terms (`ผู้จัดการ`, `หัวหน้า`, `อาวุโส`, `ผู้อำนวยการ`, `ผู้เชี่ยวชาญ`).
- **`state_manager.py:8,209-221`**: Re-exports `EXCLUDE_SENIORITY`, delegates `filter_by_seniority` to `is_senior_title`, preserves atomic temp -> `fsync` -> `os.replace` write order and `mark_seen`/`unmark` semantics, and removes all prior em dashes.
- **`src/scrapers/jobsdb.py:45,54-55,176-201,243-244`**: Adds `MAX_DETAIL_FETCHES = 60`, resets counters per `scrape()`, preserves the 3-failure circuit breaker, logs once when budget is hit, and falls back to teaser without sleeping.
- **`main.py:45-64,115,161-202,302-322,380-471,534,587` & `.env.example:12-20`**:
  - Expands `DEFAULT_KEYWORDS` (8 tracks) and `DEFAULT_TITLE_FILTER` (32 terms) using `_csv_env` fallback.
  - Preserves state invariants in `run_full_pipeline`: `filter_new_jobs` marks seen first (`main.py:381`), irrelevant/seniority/location/semantic filters run BEFORE `save_jobs(final_jobs)` (`main.py:382-405`), `notify_jobs` calls `state.unmark()` on failure (`main.py:154`), `state.save()` runs after alerts (`main.py:402`) and in `finally:` (`main.py:470`).
  - Rotates across 6 `ROTATION_ROLES` via `select_next_role()`, passes `existing_titles`/`existing_domains` to `IdeationEngine`, and sets `skip_if_saved=True` for both LLM and fallback specs in `run_full_pipeline` and `run_analyze_pipeline`.
- **`gemini_filter.py:27-46,134,148,154` & `src/extractor/llm_extractor.py:18,96-100,191-214`**:
  - Updates `PROMPT_HEADER` to Entry-level / Junior (`0-2 years`, dropping `3+ years` and Mid/Senior/Lead/Architect/Manager) with 0 em dashes.
  - In `process_unprocessed_jobs`, skips senior-titled queued jobs before calling Gemini and persists `experience_level="Senior"` with empty skills so they drain without spending quota.
- **`src/generator/ideation_engine.py:21-64,239-475` & `src/generator/markdown_exporter.py:26-64,203-224`**:
  - Adds `clean_target_tech_stack` (canonicalizes aliases/versions, removes baseline tools `git`/`github`/`gitlab`/`vs code`/`vscode`/`bash`/`postman`/`jira`, dedupes preserving order).
  - Targets Entry/Junior (0-2 years, 1-2 weeks), preserves all existing architecture guardrails, adds `existing_titles`/`existing_domains` exclusion block, raises `temperature=0.7`, and adds 3 new fallback archetypes covering all 6 rotation roles (`FALLBACK_TITLES` has 6 titles).
  - Adds `normalize_blueprint_title` and `is_duplicate_blueprint_title` (exact normalized, `SequenceMatcher >= 0.82`, token Jaccard `>= 0.75`), wired into `MarkdownExporter.is_saved`.
- **`src/storage/schema.py:129-177,254-264`, `src/storage/db.py:380-396,450-465`, `src/storage/turso_client.py:774-790,824-839`**:
  - Static/parameterized SQL only; idempotent writes and `JHUNT_REQUIRE_TURSO=1` untouched.
  - Expands `KNOWN_DBS` and `canonicalize_skill_name` (`SQL Server`, `MySQL`, `NoSQL`, `REST API`, `GraphQL`, `CI/CD`, `C#`, `.NET`, `Spring Boot`, `NestJS`, `Express`, `GitHub Actions`, `Power BI`, `BigQuery`).
  - Excludes `('non-tech', 'senior', 'lead')` in SQL and `is_senior_title` in Python across `aggregate_skill_stats`, `refresh_skill_stats`, and `get_all_extracted_skills` in both SQLite and Turso clients.
- **`docs/contexts/task-ledger.md:151`**: Task 7.6 added and ticked under Phase 7.

### Root Cause & Test Validity
All 18 new hermetic tests (plus fixture alignment in `tests/test_storage.py:1414,1425,1523,1534` and `tests/test_analyzer.py:124,131,133`) use `pathlib.Path`/`encoding="utf-8"`, mock `time.sleep` and HTTP/LLM clients, make zero network/DB calls, and fail on pre-Task-7.6 code:
- `tests/test_state_manager.py:160-206` (3 tests) -> depend on `src/extractor/seniority.py:9-60` and `state_manager.py:216`.
- `tests/test_scrapers.py:451-489` (1 test) -> depends on `src/scrapers/jobsdb.py:45,176-201,243-244`.
- `tests/test_cli.py:445-586` (4 tests) -> depend on `main.py:45-64,161-202,380-455`.
- `tests/test_extractor.py:651-656,790-805` (2 tests) -> depend on `gemini_filter.py:27-46` and `src/extractor/llm_extractor.py:207-213`.
- `tests/test_generator.py:240-269,418-465` (5 tests) -> depend on `src/generator/ideation_engine.py:21-64,239-475` and `src/generator/markdown_exporter.py:26-64,203-224`.
- `tests/test_storage.py:1591-1648` (3 tests) -> depend on `src/storage/schema.py:147-177,254-264` and `src/storage/db.py:380-396,450-465`.

---

## 3. Verification & Quality Gates

### Python Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `SEARCH_KEYWORDS`, `TITLE_FILTER`, and `GEMINI_ENABLED` before running.
- `uv run python -m unittest discover tests`: **247 / 247 passed** in `22.668s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Not applicable (zero `web/` files modified in Task 7.6; dashboard updates are scoped to Task 7.7).

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 22 Task 7.6 target, test, spec, and bookkeeping files.
- Verified no secrets, tokens, or database URLs are logged by any modified code path.

---

## 4. What Was NOT Verified

- Live scraping against JobsDB, Blognone, or JobThai, live Gemini API extraction/ideation/filtering, live Telegram notifications, and live Turso reads/writes.
- Production GitHub Actions secret values (`SEARCH_KEYWORDS`, `TITLE_FILTER`) and optional historical Turso cleanup SQL (human-run actions per spec).

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, spec requirements (including the `tests/test_analyzer.py` fixture amendment), scope checks, and repo invariants passed with zero blocking defects.

**Non-blocking**:
- `main.py:318,454` - When `exporter.export(..., skip_if_saved=True)` returns `None`, the log message still says `"Gemini unavailable and curated blueprint '...' is already saved"` even when a duplicate LLM-generated blueprint was skipped; consider rewording to a generic duplicate-blueprint skip message in a future cleanup.

---

## 6. Rule Candidates

None
