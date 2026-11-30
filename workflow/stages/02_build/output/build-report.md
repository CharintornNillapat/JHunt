# Build Report: Task 7.5 - Next.js Security Upgrade, Revalidate Route Hardening, Gemini Error Classification & Root Package Cleanup

## Summary
- **Task ID**: 7.5
- **Status**: BUILT
- **Spec**: `workflow/stages/01_spec/output/task-7.5-spec.md`
- **Target**: Upgrade `next` and `eslint-config-next` to `16.4.6` in `web/`, harden `/api/revalidate` via `web/src/lib/revalidate-auth.ts` (trimmed secret, constant-time SHA-256 comparison, sanitized 500 error response), enforce structural HTTP-status/timeout-exception classification in `src/extractor/gemini_client.py` without digit regexes on `str(err)`, remove unused root `package.json` and `package-lock.json`, add 13 hermetic tests, and preserve uncommitted Task 7.4 work intact.

---

## 1. Deliverables & Modified / Deleted Files

### 1.1 `web/package.json` and `web/package-lock.json` (Edited)
- Upgraded `"next"` (`dependencies`) and `"eslint-config-next"` (`devDependencies`) from `"16.4.0"` to `"16.4.6"`.
- Ran `cd web; npm install` to regenerate `web/package-lock.json` and `web/node_modules/`. No other `web/package.json` dependency was modified.

### 1.2 `web/src/lib/revalidate-auth.ts` (New)
- Implemented dependency-free erasable TypeScript helpers using Node built-in `node:crypto`:
  - `getRevalidateSecret(env = process.env): string | null` trims `REVALIDATE_TOKEN` and returns `null` when unset, empty, or whitespace-only.
  - `isValidRevalidateToken(providedToken, expectedSecret): boolean` hashes both inputs with SHA-256 (`utf8`) to 32-byte digests and compares them with `timingSafeEqual`, safely returning `false` for null/empty/unequal-length/multibyte tokens without `RangeError` or length leaks.

### 1.3 `web/src/app/api/revalidate/route.ts` (Edited)
- Replaced direct `process.env.REVALIDATE_TOKEN` and `token !== secret` checks with `getRevalidateSecret()` and `isValidRevalidateToken(token, secret)`.
- Removed `err.message` / `String(err)` serialization from the `catch` HTTP 500 response body (`{ message: "Failed to revalidate paths" }`), logging only the error class name server-side (`[Revalidate] Failed to revalidate paths (<errName>).`).

### 1.4 `src/extractor/gemini_client.py` (Edited)
- Added safe optional `httpx` import, `_extract_http_status(err)`, and `_is_timeout_exception(err)`.
- Updated `is_deadline_or_timeout_error(err)` to check `ValidationError` first (`False`), then structured `code`/`status_code`/`response.status_code` (`504`) and status enum (`DEADLINE_EXCEEDED`) without falling through to string matching, then `TimeoutError`/`httpx.TimeoutException`, and finally explicit `"DEADLINE_EXCEEDED" in str(err).upper()`.
- Updated `is_transient_error(err)` to use `_extract_http_status(err)` (`429, 500, 502, 503, 504`, `UNAVAILABLE`, `RESOURCE_EXHAUSTED`, `DEADLINE_EXCEEDED`, `INTERNAL`) or `is_deadline_or_timeout_error(err)`, removing all digit regexes and loose text heuristics on `str(err)`.

### 1.5 `package.json` and `package-lock.json` (Deleted at Repo Root)
- Deleted the unused root Turso MCP `package.json` and `package-lock.json`. Kept `.mcp.json`, `.claude/mcp.json`, and `web/package*.json` intact.

### 1.6 Tests (`tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_web_hygiene.py`)
- Updated legacy bare-string API error mocks in `tests/test_extractor.py` (`_MockApiError` / `TimeoutError`) and `tests/test_generator.py` (`code=429, status="RESOURCE_EXHAUSTED"`), keeping `test_extract_batch_deadline_exceeded_fallback_to_gemini_2_5_flash` intact.
- Added 4 new tests in `tests/test_extractor.py`:
  - `test_is_transient_error_rejects_digit_strings_and_non_api_exceptions`
  - `test_is_deadline_or_timeout_error_ignores_digits_and_non_504_codes`
  - `test_is_transient_error_accepts_timeout_exceptions_and_response_status_code`
  - `test_generate_does_not_retry_error_containing_500_or_1500_in_text`
- Appended 9 new tests in `tests/test_web_hygiene.py` (preserving all 8 Task 7.4 tests untouched):
  - `TestRevalidateAndPackageHygiene` (4 tests)
  - `TestRevalidateAuthBehavior` (5 tests executed directly in Node `v24.19.0`)

### 1.7 `docs/contexts/task-ledger.md` and `workflow/stages/02_build/output/build-report.md`
- Preserved Task 7.4 entry and added checked Task 7.5 entry under Phase 7 in `docs/contexts/task-ledger.md` (`Last Updated: 2026-11-30`).
- Wrote this build report for Task 7.5.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_extractor tests.test_web_hygiene -v` after adding the new tests and before editing production code:

```text
test_generate_does_not_retry_error_containing_500_or_1500_in_text ... FAIL (AssertionError: 4 != 1)
test_is_deadline_or_timeout_error_ignores_digits_and_non_504_codes ... FAIL (AssertionError: True is not false)
test_is_transient_error_accepts_timeout_exceptions_and_response_status_code ... FAIL (AssertionError: False is not true)
test_is_transient_error_classification ... FAIL (Expected TimeoutError('Connection timed out') to be 504 or deadline exceeded)
test_is_transient_error_rejects_digit_strings_and_non_api_exceptions (6 subtests) ... FAIL (AssertionError: True is not false)
test_revalidate_route_does_not_leak_raw_error_message ... FAIL
test_revalidate_route_uses_constant_time_auth_helper ... FAIL
test_root_unused_package_files_removed ... FAIL
test_web_next_version_is_upgraded_past_16_4_0 ... FAIL
test_get_revalidate_secret_treats_blank_as_null (3 subtests) ... FAIL (Missing helper module: web\src\lib\revalidate-auth.ts)
test_get_revalidate_secret_trims_valid_value ... FAIL (Missing helper module: web\src\lib\revalidate-auth.ts)
test_invalid_token_same_and_different_lengths_return_false (4 subtests) ... FAIL (Missing helper module: web\src\lib\revalidate-auth.ts)
test_null_or_empty_token_or_secret_returns_false (3 subtests) ... FAIL (Missing helper module: web\src\lib\revalidate-auth.ts)
test_valid_token_matches_exact_secret ... FAIL (Missing helper module: web\src\lib\revalidate-auth.ts)
Ran 62 tests in 2.901s - FAILED (failures=26)
```

---

## 3. Verification & Quality Gates

### 3.1 Python Hermetic Test Suite
- Environment variables cleared before run: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`.
- `uv run python -m unittest tests.test_web_hygiene -v`: all 17 tests (8 Task 7.4 + 9 Task 7.5), including all 10 Node `v24.19.0` behavior tests (`TestSiteUrlBehavior` + `TestRevalidateAuthBehavior`), executed without skipping and passed (`OK`).
- `uv run python -m unittest discover tests`: **Ran 229 tests - OK** (216 baseline + 13 new; re-verified after final bookkeeping edits).

### 3.2 Web Lint & First-Run Build
- Confirmed `web/` contains only `.env.example` (no `.env`, `.env.local`, or `.env.production*`).
- `cd web; npm run lint`: passed with **0 errors, 0 warnings** (`exit 0`).
- `cd web; npm run build`: **exited 0 on the very first invocation** on `Next.js 16.4.6 (Turbopack)` with zero `SecurityFatalError`.

### 3.3 Scope, Git Hygiene & Em Dash Scan
- `git diff --stat` and `git status --porcelain --untracked-files=all` show only preserved Task 7.4 files plus Task 7.5 allowed target paths (`D package-lock.json`, `D package.json`), bookkeeping files, and `task-7.5-spec.md`.
- Em dash (`U+2014`) count across all Task 7.5 target/bookkeeping files and `task-7.5-spec.md`: `0` everywhere.

---

## 4. What Was NOT Verified
- Live HTTP requests against `/api/revalidate` on a deployed Vercel server or live `REVALIDATE_TOKEN` environment secret.
- Live Gemini API error objects from `google-genai`, live Turso queries, and live GitHub Actions `scraper_cron.yml` runs.
- Deletion of the git-ignored local root `node_modules/` folder on disk (explicitly out of scope for Task 7.5; left for user if desired).
