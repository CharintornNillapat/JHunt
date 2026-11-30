# Task 7.5 Review Report: Next.js Security Upgrade, Revalidate Route Hardening, Gemini Error Classification & Root Package Cleanup

- **Task ID**: 7.5
- **Date**: 2026-11-30
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - New: `web/src/lib/revalidate-auth.ts`
  - Modified: `web/package.json`, `web/package-lock.json`, `web/src/app/api/revalidate/route.ts`, `src/extractor/gemini_client.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_web_hygiene.py`
  - Deleted: `package.json`, `package-lock.json` (repo root only)
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
  - Preserved in working tree (already APPROVED): Task 7.4 files (`web/src/lib/site-url.ts`, `web/src/app/layout.tsx`, `web/src/app/robots.ts`, `web/src/app/sitemap.ts`, `web/src/lib/turso.ts`, `web/.env.example`, `README.md`, `HANDOFF.md`, `workflow/stages/01_spec/output/task-7.4-spec.md`, `workflow/stages/03_review/output/task-7.4-review.md`)
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.5 upgrades `next` and `eslint-config-next` from `16.4.0` to `16.4.6` (user-approved) so `npm run build` passes on the first invocation without `SecurityFatalError`, hardens `POST /api/revalidate` via a constant-time SHA-256 token verification helper (`web/src/lib/revalidate-auth.ts`) and sanitized HTTP 500 responses, refactors `src/extractor/gemini_client.py` to strictly structural HTTP status/enum/timeout-exception classification without digit regexes on `str(err)`, deletes the unused root `package.json` and `package-lock.json`, and adds 13 hermetic tests (bringing the suite to 229 tests) while preserving all uncommitted Task 7.4 changes intact. All independent verification gates pass with zero blocking issues.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` across all 12 Task 7.5 target/bookkeeping paths (`web/package.json`, `web/package-lock.json`, `web/src/lib/revalidate-auth.ts`, `web/src/app/api/revalidate/route.ts`, `src/extractor/gemini_client.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_web_hygiene.py`, `package.json`, `package-lock.json`, `docs/contexts/task-ledger.md`, `README.md`).
- All 12 paths returned exit code `1` (none ignored).

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` contain only:
  - Preserved uncommitted Task 7.4 files (`APPROVED` in `workflow/stages/03_review/output/task-7.4-review.md`), untouched by Task 7.5 except the allowed appends to `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`, and `workflow/stages/02_build/output/build-report.md`.
  - Allowed Task 7.5 target paths, including deleted root `package.json` (`D`) and `package-lock.json` (`D`).
  - Stage outputs (`workflow/stages/01_spec/output/task-7.5-spec.md`).
- Verified `.mcp.json`, `.claude/mcp.json`, `.gitignore`, `.github/workflows/`, `requirements.txt`, `requirements.lock`, and `AGENTS.md` were not modified.

### Deliverable & Invariant Checks
- **`web/package.json:17,34` & `web/package-lock.json`**: Only `next` and `eslint-config-next` upgraded to `"16.4.6"` (explicitly approved by user). No new runtime dependencies added.
- **`web/src/lib/revalidate-auth.ts:1-24`**: Imports only Node built-in `node:crypto` (`createHash`, `timingSafeEqual`). `getRevalidateSecret()` trims `env.REVALIDATE_TOKEN` and returns `null` for unset/empty/whitespace values (`AGENTS.md` env invariant). `isValidRevalidateToken()` rejects non-string/empty inputs and compares 32-byte SHA-256 digests with `timingSafeEqual`, preventing length-leak timing side-channels and `RangeError` on multi-byte UTF-8 or unequal lengths.
- **`web/src/app/api/revalidate/route.ts:5-45`**: Uses `getRevalidateSecret()` and `isValidRevalidateToken(token, secret)`. In `catch (err: unknown)`, logs only `err.name` (or `"UnknownError"`) and returns `{ message: "Failed to revalidate paths" }` with HTTP 500 (no `err.message`, `String(err)`, or `error` field). Happy path unchanged.
- **`src/extractor/gemini_client.py:20-23,92-164`**:
  - `_extract_http_status()` reads `.code`, `.status_code`, or `.response.status_code` (safely rejecting `bool` via `not isinstance(code, bool)`) and `.status` / `.status_code_name`.
  - `_is_timeout_exception()` checks `TimeoutError` and optional `httpx.TimeoutException`.
  - `is_deadline_or_timeout_error()` guards `ValidationError`, never falls through to string matching when structured code/status exists, checks `_is_timeout_exception()`, and otherwise matches only explicit `"DEADLINE_EXCEEDED"`.
  - `is_transient_error()` guards `ValidationError`, classifies HTTP `429, 500, 502, 503, 504` and gRPC enums (`UNAVAILABLE`, `RESOURCE_EXHAUSTED`, `DEADLINE_EXCEEDED`, `INTERNAL`), delegates untyped errors only to `is_deadline_or_timeout_error()`, and removes all digit regexes (`503`, `429`, `(500|502)`, `504`) and loose prose searches on `str(err)`.
  - `is_daily_quota_exhausted`, `calculate_backoff_sleep`, and `BaseGeminiService._generate` flow left untouched.
- **Root `package.json` & `package-lock.json`**: Deleted at repo root; `web/package.json` and `web/package-lock.json` preserved.
- **`docs/contexts/task-ledger.md:4,149-150`**: Preserves Task 7.4 entry and adds checked Task 7.5 entry under Phase 7 (`Last Updated: 2026-11-30`).

### Root Cause & Test Validity
All 13 new tests are 100% hermetic, use `pathlib.Path` with `encoding="utf-8"`, mock `time.sleep`, make zero network/DB/API calls, and fail on the pre-Task-7.5 codebase:
- `tests/test_extractor.py:300-346` (4 new tests + structured `_MockApiError` updates):
  - `test_is_transient_error_rejects_digit_strings_and_non_api_exceptions` -> depends on `src/extractor/gemini_client.py:140-163` removing digit regexes on `str(err)`.
  - `test_is_deadline_or_timeout_error_ignores_digits_and_non_504_codes` -> depends on `src/extractor/gemini_client.py:132-142` guarding `ValidationError` and returning early when structured code/status is present.
  - `test_is_transient_error_accepts_timeout_exceptions_and_response_status_code` -> depends on `src/extractor/gemini_client.py:98,119-125,139-140` (`response.status_code` and `_is_timeout_exception`).
  - `test_generate_does_not_retry_error_containing_500_or_1500_in_text` -> depends on `src/extractor/gemini_client.py:140-163` not retrying plain `ValueError` containing `500`/`1500`.
- `tests/test_generator.py:294`: updated mock to structured `code=429, status="RESOURCE_EXHAUSTED"`.
- `tests/test_web_hygiene.py` (8 Task 7.4 tests preserved intact + 9 new Task 7.5 tests):
  - `TestRevalidateAndPackageHygiene` (4 tests) -> depend on `web/src/app/api/revalidate/route.ts:5-8,11,20,39-43`, `web/package.json:17,34`, and deletion of root `package.json`/`package-lock.json`.
  - `TestRevalidateAuthBehavior` (5 tests executed directly in Node v24 via temp `.mts`) -> depend on `web/src/lib/revalidate-auth.ts:1-24`.

---

## 3. Verification & Quality Gates

### Python Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, and `REVALIDATE_TOKEN` before execution.
- `uv run python -m unittest tests.test_web_hygiene -v`: **17 / 17 passed** in `2.281s` (all 10 Node v24 behavior tests executed, none skipped).
- `uv run python -m unittest discover tests`: **229 / 229 passed** in `14.915s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Verified only `web/.env.example` exists in `web/` (no `.env`, `.env.local`, or `.env.production*`).
- `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
- `cd web; npm run build`: exited `0` **on the very first invocation** on `Next.js 16.4.6 (Turbopack)` with zero `SecurityFatalError`, zero Turso database URL leaks, and all routes compiled cleanly.

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 10 Task 7.5 target/bookkeeping/spec files (`web/package.json`, `web/src/lib/revalidate-auth.ts`, `web/src/app/api/revalidate/route.ts`, `src/extractor/gemini_client.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`, `workflow/stages/01_spec/output/task-7.5-spec.md`).

---

## 4. What Was NOT Verified

- Live HTTP requests against `/api/revalidate` on a deployed Vercel server with a real `REVALIDATE_TOKEN`.
- Live Gemini API error objects from `google-genai`, live Turso queries/writes, Telegram alerts, and GitHub Actions `scraper_cron.yml` execution.
- Manual deletion of the git-ignored local root `node_modules/` folder on disk (out of scope for Task 7.5).

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, spec requirements, scope checks (including Task 7.4 preservation), and repo invariants passed with zero blocking defects.

**Non-blocking**:
- `README.md` still records `216` tests from Task 7.4 (left untouched per Task 7.5 Out of Scope; can be refreshed to `229` in a later doc pass).

---

## 6. Rule Candidates

None
