# Build Report: Task 7.9.1 - Surgical Hotfix for Non-Existent `s.skill` SQL Column in `web/src/lib/turso.ts`

## Summary
- **Task ID**: 7.9.1
- **Status**: BUILT
- **Target**: Remove the non-existent `s.skill` SQL column from `getMarketAnalytics()` and `getSkillGapBaseData()` in `web/src/lib/turso.ts` (where `src/storage/schema.py` defines `skills_extracted.skill_name` rather than `skill`), preventing SQLite/Turso `no such column: s.skill` query rejections that previously forced fallback to `SELECT * FROM skills_extracted` without `jobs` title/salary columns (`job_title`, `min_salary`, `max_salary`, `currency`). Add a hermetic SQLite schema parity test in `tests/test_web_hygiene.py`.

---

## 1. Deliverables & Modified Files (Strict 4-File Allowlist)

### 1.1 `web/src/lib/turso.ts` (Edited)
- Removed `s.skill,` from the joined `SELECT` list in `getMarketAnalytics()` and `getSkillGapBaseData()`.
- Verified all SQL column references across `web/src/lib/turso.ts` against `src/storage/schema.py` (`jobs`, `skills_extracted`, `generated_projects`, `skill_stats`), while keeping JS object fallback `row.skill` in `extractSkillTokensFromRow()` and `getSkillGapBaseData()` intact.

### 1.2 `tests/test_web_hygiene.py` (Edited)
- Added `TestTursoSqlSchemaParity.test_turso_ts_queries_match_python_sqlite_schema`: initializes an in-memory `sqlite3` database from `src.storage.schema.SCHEMA_STATEMENTS`, inserts sample rows into `jobs`, `skills_extracted`, and `skill_stats`, extracts all `SELECT ...` queries in `getMarketAnalytics()` and `getSkillGapBaseData()` (including `compRes`) directly from `web/src/lib/turso.ts`, executes them against the real SQLite schema asserting `job_title`, `min_salary`, `max_salary`, `currency`, and `mid_salary` values, and asserts no `\bs\.skill\b` pattern remains in `web/src/lib/turso.ts`.

### 1.3 Bookkeeping
- Updated `docs/contexts/task-ledger.md` with Task 7.9.1 under Phase 7.
- Updated `workflow/stages/02_build/output/build-report.md` with proof-of-failure and verification results.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_web_hygiene.TestTursoSqlSchemaParity -v` after adding `TestTursoSqlSchemaParity` to `tests/test_web_hygiene.py` and before editing `web/src/lib/turso.ts`:

```text
test_turso_ts_queries_match_python_sqlite_schema (tests.test_web_hygiene.TestTursoSqlSchemaParity.test_turso_ts_queries_match_python_sqlite_schema) ... ERROR

======================================================================
ERROR: test_turso_ts_queries_match_python_sqlite_schema (tests.test_web_hygiene.TestTursoSqlSchemaParity.test_turso_ts_queries_match_python_sqlite_schema)
----------------------------------------------------------------------
Traceback (most recent call last):
  File "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\tests\test_web_hygiene.py", line 798, in test_turso_ts_queries_match_python_sqlite_schema
    market_join_rows = conn.execute(market_sqls[0]).fetchall()
                       ~~~~~~~~~~~~^^^^^^^^^^^^^^^^
sqlite3.OperationalError: no such column: s.skill

----------------------------------------------------------------------
Ran 1 test in 0.009s

FAILED (errors=1)
```

---

## 3. Verification Results

- **Full Python & Node v24 Hermetic Suite** (`TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER` unset, no network):
  - `uv run python -m unittest discover tests`: **281/281 tests passed** (`OK`).
  - `uv run python -m unittest tests.test_web_hygiene.TestTursoSqlSchemaParity -v`: **1/1 passed** (`OK`).
- **Next.js Lint & Production Build** (run inside `web/` with Turso/URL/revalidate env vars unset):
  - `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
  - `cd web; npm run build`: exited `0` (TypeScript check and all 9 routes built cleanly).
- **Hygiene & Scope Checks**:
  - `U+2014` em-dash count across all 4 touched files: **0**.
  - `git status --porcelain --untracked-files=all` contains strictly the 4 allowlisted files (`docs/contexts/task-ledger.md`, `tests/test_web_hygiene.py`, `web/src/lib/turso.ts`, `workflow/stages/02_build/output/build-report.md`).

## 4. Not Verified (Out of Scope / Environment Boundaries)
- Live Turso cloud query execution and deployed Vercel `/analytics` verification after commit/deploy (no live Turso writes or `git commit`/`git push` executed in Stage 02).
