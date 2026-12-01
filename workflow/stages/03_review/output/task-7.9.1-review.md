# Task 7.9.1 Review Report: Surgical Hotfix for Non-Existent `s.skill` SQL Column in `web/src/lib/turso.ts`

- **Task ID**: 7.9.1
- **Date**: 2026-12-01
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - Modified: `web/src/lib/turso.ts`, `tests/test_web_hygiene.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.9.1 surgically removes the non-existent `s.skill` column reference from the joined `SELECT ... FROM skills_extracted s LEFT JOIN jobs j` queries in `getMarketAnalytics()` (`web/src/lib/turso.ts:304`) and `getSkillGapBaseData()` (`web/src/lib/turso.ts:493`) so Turso/SQLite no longer rejects the primary query with `no such column: s.skill` and falls back to `SELECT * FROM skills_extracted` (which lacked `jobs` salary/title columns and caused `Junior Avg Salary` / `Entry/Junior Compensation Benchmarks` to render `N/A`/empty on Vercel). It also adds a hermetic `TestTursoSqlSchemaParity` regression test in `tests/test_web_hygiene.py` that executes the actual extracted SQL literals against an in-memory SQLite database initialized with `src.storage.schema.SCHEMA_STATEMENTS`. All independent verification gates pass with zero blocking defects.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` on all 4 target/bookkeeping files (`web/src/lib/turso.ts`, `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`).
- All 4 returned exit code `1` (none git-ignored).

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` show strictly the 4 allowlisted files (`M docs/contexts/task-ledger.md`, `M tests/test_web_hygiene.py`, `M web/src/lib/turso.ts`, `M workflow/stages/02_build/output/build-report.md`) with zero untracked files.
- Zero changes to `web/package.json`, DB schema (`src/storage/schema.py`), or `.github/workflows/`.

### Root Cause, Schema Parity & Security Checks
- **`web/src/lib/turso.ts:304,493`**: Removed `s.skill,` from both `SELECT` clauses while preserving all static/parameterized SQL queries, `NOT IN ('non-tech', 'senior', 'lead')` filters, live Turso schema compatibility, and secret-free startup log (`turso.ts:51`). Verified zero `s\.skill` occurrences remain in `web/src/lib/turso.ts`.
- **`tests/test_web_hygiene.py:714-830` (`TestTursoSqlSchemaParity`)**:
  - Hermetic 100% (in-memory `sqlite3.connect(":memory:")`, `pathlib.Path` + `encoding="utf-8"`, zero network or live Turso calls).
  - Extracts all `SELECT` SQL literals from `getMarketAnalytics()` (`>= 3` queries) and `getSkillGapBaseData()` (`>= 3` queries, including `compRes`) directly from `web/src/lib/turso.ts`, executes them against `SCHEMA_STATEMENTS` seeded with `jobs`, `skills_extracted`, and `skill_stats` rows, asserts returned `job_title`, `min_salary`, `max_salary`, `currency`, and `mid_salary` values, and asserts no `s\.skill` pattern exists in `turso.ts`.
  - Fails directly on pre-hotfix code (`sqlite3.OperationalError: no such column: s.skill`) and depends directly on `web/src/lib/turso.ts:304,493`.
- **`docs/contexts/task-ledger.md:155`**: Task 7.9.1 recorded and ticked under Phase 7.

---

## 3. Verification & Quality Gates

### Python & Node v24 Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, and `LLM_PROVIDER` before execution.
- `uv run python -m unittest tests.test_web_hygiene.TestTursoSqlSchemaParity -v`: **1 / 1 passed** in `0.002s` (`OK`).
- `uv run python -m unittest discover tests`: **281 / 281 passed** in `20.041s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
- `cd web; npm run build`: exited `0` (`Next.js 16.4.6 (Turbopack)`, compiled in `879ms`, TypeScript `2.6s`, static pages `9/9`, zero DB URL leaks).

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 4 touched files (`web/src/lib/turso.ts`, `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`) and this review report.

---

## 4. What Was NOT Verified

- Live Turso cloud query execution and deployed Vercel `/analytics` salary rendering after commit/deploy.
- `git commit`, `git push`, production pipeline runs, or CI workflows (prohibited without direct user approval).

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, 4-file scope check, SQL schema parity test, lint/build checks, and repo invariants passed with zero blocking defects.

---

## 6. Rule Candidates

- Any new or modified SQL query in `web/src/lib/turso.ts` must be verified against `src/storage/schema.py` via `TestTursoSqlSchemaParity` so non-existent columns cannot silently trigger legacy fallbacks in production.
