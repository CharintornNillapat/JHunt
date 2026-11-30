# Task 7.5 Spec: Next.js Security Upgrade, Revalidate Route Hardening, Gemini Error Classification & Root Package Cleanup

## 1. Metadata & References

- **Task ID**: 7.5
- **Date**: 2026-11-30
- **Baseline**: Commit `b6ddb3c` with uncommitted **Task 7.4** (`APPROVED`) changes in the working tree. Baseline hermetic test suite: 216 tests passing (`uv run python -m unittest discover tests`).
- **User Authorization**: User explicitly approved executing Task 7.5 (including upgrading `next` and `eslint-config-next` in `web/package.json` and updating `web/package-lock.json`) through Spec -> Build -> Review before committing/pushing.
- **Working-Tree Separation (Task 7.4 vs Task 7.5)**:
  - **Task 7.4 files already in working tree (DO NOT revert, commit, or modify in Task 7.5)**:
    - Untracked: `web/src/lib/site-url.ts`, `workflow/stages/01_spec/output/task-7.4-spec.md`, `workflow/stages/03_review/output/task-7.4-review.md`
    - Modified: `web/src/app/layout.tsx`, `web/src/app/robots.ts`, `web/src/app/sitemap.ts`, `web/src/lib/turso.ts`, `web/.env.example`, `README.md`, `HANDOFF.md` (git-excluded via `.git/info/exclude:10`)
  - **Shared / extended files (Task 7.4 changes must remain intact; Task 7.5 only appends/updates its own sections)**:
    - `tests/test_web_hygiene.py` (preserve all 8 Task 7.4 tests untouched; append Task 7.5 test classes)
    - `docs/contexts/task-ledger.md` (preserve Task 7.4 entry; add Task 7.5 entry under Phase 7)
    - `workflow/stages/02_build/output/build-report.md` (write Task 7.5 build report)
- **Target paths for Task 7.5** (the complete allowed list):
  - New: `web/src/lib/revalidate-auth.ts`
  - Edit: `web/package.json`, `web/package-lock.json`, `web/src/app/api/revalidate/route.ts`, `src/extractor/gemini_client.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_web_hygiene.py`
  - Delete: `package.json`, `package-lock.json` (repo root only; never `web/package.json` or `web/package-lock.json`)
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` that none of the Task 7.5 target paths are git-ignored.
- **Skills**: `antislop`, `antislop-code`, `antislop-copywriting`. No visual UI or component changes, so design skills (`emil-design-eng`, `impeccable`, `taste-skill`) add no requirements.

## 2. Goal

Resolve the Next.js 16.4.0 build security block, harden `/api/revalidate` against whitespace tokens, timing side-channels, and raw error leaks, enforce structural HTTP-status transient error classification in `gemini_client.py`, and remove the unused root Turso MCP package files.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.5 (code, docstrings, comments, tests, ledger, reports) must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Only upgrade `next` and `eslint-config-next` to `16.4.6` in `web/package.json` and regenerate `web/package-lock.json` (explicitly approved by user). Add zero new runtime packages (use Node built-in `node:crypto`). Do not touch `requirements.txt`, `requirements.lock`, `.github/workflows/`, `.gitignore`, `.mcp.json`, `.claude/mcp.json`, or `AGENTS.md`.
- **Web guidance**: Read `web/AGENTS.md` before editing `web/` and consult relevant guides in `web/node_modules/next/dist/docs/` after upgrading Next.js if any API signature changes.
- **Repository invariants**:
  - Empty or whitespace-only environment variables (`REVALIDATE_TOKEN`) must count as unset.
  - Security: never log or return raw internal error messages, secrets, tokens, or database URLs in HTTP responses or console logs.
  - LLM (Gemini): fail open; classify transient errors by HTTP status code (`429, 500, 502, 503, 504`), structured gRPC/Google status enums (`UNAVAILABLE`, `RESOURCE_EXHAUSTED`, `DEADLINE_EXCEEDED`, `INTERNAL`), Python timeout exceptions, or explicit `DEADLINE_EXCEEDED`, never by searching `str(e)` for digits.
  - Tests: 100% hermetic, zero network calls, `time.sleep` mocked, and `TURSO_*`, `GEMINI_*`, `TELEGRAM_*` blanked during execution.
  - Windows & text: use `pathlib.Path` and `encoding="utf-8"` for all file reads/writes in Python tests.
- **Safety**: Do not run `python main.py run|alert|analyze`, `python notifier.py`, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **Next.js 16.4.0 security build failure**:
   - `web/package.json:17` pins `"next": "16.4.0"` and `web/package.json:34` pins `"eslint-config-next": "16.4.0"`.
   - As recorded in `workflow/stages/03_review/output/task-7.4-review.md:62`, `cd web; npm run build` fails on its first invocation with Next.js `SecurityFatalError`.
   - Verified via npm registry (`npm view next dist-tags --json` and `npm view next@16.4.6 peerDependencies --json`): latest stable Next 16 is `16.4.6`, latest stable `eslint-config-next` is `16.4.6`, and peer dependencies (`react: ^19.0.0`, `react-dom: ^19.0.0`, `eslint: >=9.0.0`, `typescript: >=3.3.1`) match `web/package.json` (`react: 19.3.0`, `eslint: ^9`, `typescript: ^5`).
2. **`web/src/app/api/revalidate/route.ts` hardening gaps**:
   - `route.ts:7-8`: `const secret = process.env.REVALIDATE_TOKEN; if (!secret)` does not `.trim()`, so a whitespace-only value (`"   "`) is treated as configured instead of unset (HTTP 500).
   - `route.ts:15-21`: `if (!token || token !== secret)` uses non-constant-time `!==` string comparison.
   - `route.ts:34-40`: `catch (err: unknown)` extracts `err instanceof Error ? err.message : String(err)` and returns `{ message: "Failed to revalidate paths", error: errorMsg }` in the HTTP 500 response body, leaking raw internal error text to callers.
3. **`src/extractor/gemini_client.py` digit-searching in `str(err)`**:
   - `gemini_client.py:87-110` (`is_deadline_or_timeout_error`): checks `code == 504` and `status == "DEADLINE_EXCEEDED"` at lines 91-100, but when a non-504 code (such as `404` or `400`) is present it falls through to lines 102-110 and runs `re.search(r"\b504\b", err_str)` plus loose substring matches.
   - `gemini_client.py:142-167` (`is_transient_error`): when an exception has no `code` or `status` attribute, it runs `re.search(r"\b503\b", err_str)`, `re.search(r"\b429\b", err_str)`, `re.search(r"\b(500|502)\b", err_str)`, `is_deadline_or_timeout_error(err)` (`\b504\b`), and loose text matches (`"unavailable"`, `"quota"`, `"rate limit"`, `"internal error"`, `"bad gateway"`, `"timed out"`, `"timeout"`). Any non-API error or job-text error containing standalone `500`, `502`, `503`, `504`, or `429` (e.g. `ValueError("Salary 500 THB/hr")`) is misclassified as transient and triggers retries and sleeps. This violates the `AGENTS.md` LLM invariant.
   - Several legacy tests in `tests/test_extractor.py:331,342,431,445-446,460,486-522,536` and `tests/test_generator.py:294` still mock API failures as bare `Exception("503 ...")` / `Exception("429 ...")` without `.code` or `.status`, whereas `google.genai.errors.APIError` always sets `.code` (int) and `.status` (str).
4. **Root `package.json` and `package-lock.json` audit**:
   - Root `package.json:1-29` (tracked in git alongside `package-lock.json`) contains a copy-pasted README badge line as `"description"`, a nonexistent `"main": "index.js"`, and two Turso MCP packages (`"@tursodatabase/mcp": "npm:mcp-turso-cloud@^0.0.11"` and `"mcp-turso-cloud": "^0.0.11"`).
   - Verified via codebase search: `.mcp.json:4-8` and `.claude/mcp.json:4-8` invoke `npx -y mcp-turso-cloud` directly (and `AGENTS.md:129` / `HANDOFF.md:49,53` forbid agent use of the Turso MCP / `TURSO_API_TOKEN`); `.github/workflows/scraper_cron.yml` does not reference root `package.json`; `web/` is a standalone npm project with its own `web/package.json` and `web/package-lock.json`.
   - `docs/audits/2026-10-12-architecture-reflection.md:128,142` already identified the misleading `@tursodatabase/mcp` alias and recommended dropping root `package.json`. Removing root `package.json` and `package-lock.json` is safe and has zero impact on Python, CI, or `web/`.

## 5. Proposed Changes

### 5.1 `web/package.json` and `web/package-lock.json`

- Update `web/package.json`:
  - `"next": "16.4.6"` (line 17)
  - `"eslint-config-next": "16.4.6"` (line 34)
- Run `cd web; npm install` to update `web/package-lock.json` and `web/node_modules/`. Do not upgrade any other dependencies in `web/package.json`.

### 5.2 New `web/src/lib/revalidate-auth.ts`

Create a small, erasable-TypeScript helper module importing only Node's built-in `node:crypto` (no Next.js imports, so `tests/test_web_hygiene.py` can execute it directly in Node v24 just like `web/src/lib/site-url.ts`):

```ts
import { createHash, timingSafeEqual } from "node:crypto";

export function getRevalidateSecret(
  env: Record<string, string | undefined> = process.env
): string | null

export function isValidRevalidateToken(
  providedToken: string | null | undefined,
  expectedSecret: string
): boolean
```

Exact behavior:
- `getRevalidateSecret(env)`: reads `(env.REVALIDATE_TOKEN ?? "").trim()`. Returns the trimmed non-empty string, or `null` if unset, empty, or whitespace-only.
- `isValidRevalidateToken(providedToken, expectedSecret)`:
  - If `typeof providedToken !== "string"` or `providedToken.length === 0` or `expectedSecret.length === 0`, return `false`.
  - Compute fixed 32-byte SHA-256 digests of both values (`createHash("sha256").update(providedToken, "utf8").digest()` and `createHash("sha256").update(expectedSecret, "utf8").digest()`) and return `timingSafeEqual(providedDigest, expectedDigest)`.
  - Hashing both inputs to 32-byte buffers ensures `timingSafeEqual` never throws `RangeError` on unequal byte lengths (including multi-byte UTF-8 inputs) and does not leak secret length via an early length check.

### 5.3 `web/src/app/api/revalidate/route.ts`

- Import `getRevalidateSecret` and `isValidRevalidateToken` from `@/lib/revalidate-auth`.
- Replace `const secret = process.env.REVALIDATE_TOKEN;` with `const secret = getRevalidateSecret();`. If `!secret`, return HTTP 500 `{ message: "Server misconfiguration" }`.
- Replace `if (!token || token !== secret)` with `if (!isValidRevalidateToken(token, secret))` returning HTTP 401 `{ message: "Unauthorized" }`.
- In the `catch (err: unknown)` block:
  - Do not extract `err.message` or `String(err)` into the response.
  - Log a secret-free server-side diagnostic using only the error class name (e.g. `const errName = err instanceof Error ? err.name : "UnknownError"; console.error(\`[Revalidate] Failed to revalidate paths (\${errName}).\`);`).
  - Return `NextResponse.json({ message: "Failed to revalidate paths" }, { status: 500 })` (no `error` field).
- Keep the happy path (`clearSkillGapCache()`, `clearSkillGapResponseCache()`, `revalidatePath("/")`, `revalidatePath("/analytics")`, and JSON response `{ revalidated: true, paths: ["/", "/analytics"], now: Date.now() }`) unchanged.

### 5.4 `src/extractor/gemini_client.py`

Refactor transient and deadline error classification to be strictly structural (HTTP status code, structured status enum, Python/httpx timeout exception types, or explicit `DEADLINE_EXCEEDED`), removing all digit regexes and loose prose checks on `str(err)`:

1. Add private helper:
   ```python
   def _extract_http_status(err: Any) -> Tuple[Optional[int], Optional[str]]:
   ```
   - Reads `code` from `getattr(err, "code", None)`; if `None`, falls back to `getattr(err, "status_code", None)`; if still `None`, falls back to `getattr(getattr(err, "response", None), "status_code", None)`.
   - Converts `code` to `int` only when `code is not None and not isinstance(code, bool)` (catching `(ValueError, TypeError)`).
   - Reads `status` from `getattr(err, "status", None)` or `getattr(err, "status_code_name", None)`, stripped and uppercased if non-empty string; otherwise `None`.
   - Returns `(code_int, status_upper)`.

2. Add private helper for timeout exception types:
   ```python
   def _is_timeout_exception(err: Any) -> bool:
   ```
   - Returns `True` if `isinstance(err, TimeoutError)`.
   - Also checks `httpx.TimeoutException` (importing `httpx` safely with `try: import httpx except ImportError: httpx = None` at module level so stdlib-only environments still work).

3. Update `is_deadline_or_timeout_error(err: Any) -> bool`:
   - If `isinstance(err, ValidationError) or "validationerror" in type(err).__name__.lower()`: return `False`.
   - Call `code_int, status_upper = _extract_http_status(err)`.
   - If `code_int is not None or status_upper is not None`:
     - Return `(code_int == 504) or (status_upper == "DEADLINE_EXCEEDED")`.
     - Never fall through to string inspection when a structured code/status exists.
   - If `_is_timeout_exception(err)`: return `True`.
   - Return `"DEADLINE_EXCEEDED" in str(err).upper()`. (Exact status token only; remove `r"\b504\b"`, `"gateway timeout"`, `"gateway_timeout"`, and `"deadline exceeded"`.)

4. Update `is_transient_error(err: Any) -> TransientErrorInfo`:
   - If `isinstance(err, ValidationError) or "validationerror" in type(err).__name__.lower()`:
     - Return `TransientErrorInfo(False, False, False, False)`.
   - Call `code_int, status_upper = _extract_http_status(err)`.
   - If `code_int is not None or status_upper is not None`:
     - `is_503 = (code_int == 503) or (status_upper == "UNAVAILABLE")`
     - `is_rate_limit = (code_int == 429) or (status_upper == "RESOURCE_EXHAUSTED")`
     - `is_504_or_deadline = (code_int == 504) or (status_upper == "DEADLINE_EXCEEDED")`
     - `is_server_error = (code_int in (500, 502)) or (status_upper == "INTERNAL")`
     - `is_transient = is_503 or is_rate_limit or is_504_or_deadline or is_server_error`
     - Return `TransientErrorInfo(is_transient, is_503, is_rate_limit, is_504_or_deadline)`.
   - Otherwise (no structured status code/status):
     - If `is_deadline_or_timeout_error(err)`:
       - Return `TransientErrorInfo(True, False, False, True)`.
     - Return `TransientErrorInfo(False, False, False, False)`.
   - Remove the entire string/digit regex block (`gemini_client.py:142-167`).
   - Do not modify `is_daily_quota_exhausted`, `calculate_backoff_sleep`, or `BaseGeminiService._generate` flow.

### 5.5 Update Existing Legacy Mocks in `tests/test_extractor.py` and `tests/test_generator.py`

- In `tests/test_extractor.py`:
  - Define a module-level `_MockApiError(Exception)` helper with `code=None, status=None, response=None`.
  - Update existing retry/fallback/deadline/circuit-breaker/classification tests (`test_extract_batch_retry_on_rate_limit`, `test_extract_batch_returns_empty_when_retries_exhausted`, `test_generate_respects_overall_wall_clock_deadline`, `test_extract_batch_503_fallback_to_gemini_2_5_flash`, `test_extract_batch_504_fallback_to_gemini_2_5_flash`, `test_is_transient_error_classification`, `test_circuit_opens_after_consecutive_failed_calls`) to pass structured `_MockApiError` / `TimeoutError` objects instead of bare `Exception("503 ...")` strings. Keep `test_extract_batch_deadline_exceeded_fallback_to_gemini_2_5_flash` testing `Exception("DEADLINE_EXCEEDED: ...")` as-is.
- In `tests/test_generator.py:293-296`:
  - Update `test_generate_project_spec_retry_on_transient_error` to raise a structured API error with `code=429, status="RESOURCE_EXHAUSTED"` instead of bare `Exception("429 RESOURCE_EXHAUSTED")`.

### 5.6 Delete Root `package.json` and `package-lock.json`

- Delete `package.json` and `package-lock.json` at the repository root (`C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\package.json` and `package-lock.json`).
- Do NOT delete or modify `web/package.json`, `web/package-lock.json`, `.mcp.json`, or `.claude/mcp.json`.

### 5.7 Bookkeeping

- `docs/contexts/task-ledger.md`: add a Task 7.5 entry under Phase 7 and keep "Last Updated" at `2026-11-30`. Tick the checkbox only after the Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.5 proof-of-failure output, modified/deleted files, test counts, and lint/build results.

## 6. Hermetic Test Plan

All tests are 100% hermetic (no network, no real Turso/Gemini/Telegram, `time.sleep` mocked, env vars blanked).

### 6.1 New Tests in `tests/test_extractor.py` (4 new tests)

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_is_transient_error_rejects_digit_strings_and_non_api_exceptions` | `ValueError("Salary 500 THB/hr")`, `ValueError("Room 502")`, `ValueError("Team of 503 engineers")`, `ValueError("Office 504")`, `ValueError("Building 429 Silom")`, and `RuntimeError("Input exceeded 1500 chars; error 500")` all return `is_transient == False` | `gemini_client.py:146-165` matches `\b503\b`, `\b429\b`, `\b(500\|502)\b`, and `\b504\b` in `str(err)` |
| `test_is_deadline_or_timeout_error_ignores_digits_and_non_504_codes` | `ValueError("Office 504")` and `_MockApiError("Item 504 not found", code=404)` both return `False`; `ValidationError` containing `"DEADLINE_EXCEEDED"` returns `False` | `gemini_client.py:91-110` falls through non-504 codes to `\b504\b` string match and does not guard `ValidationError` |
| `test_is_transient_error_accepts_timeout_exceptions_and_response_status_code` | `TimeoutError("read timed out")` returns `is_transient=True, is_504_or_deadline=True`; error with `.response.status_code = 502` returns `is_transient=True`; error with `.response.status_code = 400` returns `is_transient=False` | Current code does not inspect `err.response.status_code` (returns `False` for `.response.status_code = 502`) |
| `test_generate_does_not_retry_error_containing_500_or_1500_in_text` | `generate_content.side_effect = ValueError("Failed parsing job with salary 500 and limit 1500")` with `patch("time.sleep")` returns `{}` with `call_count == 1` and `mock_sleep.call_count == 0` | Current code matches `\b500\b`, retries 4 times, and calls `time.sleep` 3 times |

### 6.2 New Tests in `tests/test_web_hygiene.py` (9 new tests; preserve all 8 existing Task 7.4 tests)

**Class `TestRevalidateAndPackageHygiene`** (4 tests, always runs):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_revalidate_route_uses_constant_time_auth_helper` | `web/src/app/api/revalidate/route.ts` imports `getRevalidateSecret` and `isValidRevalidateToken`, contains no direct `process.env.REVALIDATE_TOKEN`, and contains no `!== secret` | `route.ts:7,16` reads `process.env.REVALIDATE_TOKEN` directly and uses `token !== secret` |
| `test_revalidate_route_does_not_leak_raw_error_message` | `web/src/app/api/revalidate/route.ts` contains no `err.message`, `String(err)`, or `error: errorMsg` | `route.ts:35-37` serializes `err.message` / `String(err)` into the 500 JSON response |
| `test_web_next_version_is_upgraded_past_16_4_0` | `web/package.json` `dependencies.next` and `devDependencies["eslint-config-next"]` are both `"16.4.6"` | Both are `"16.4.0"` today |
| `test_root_unused_package_files_removed` | Neither `ROOT / "package.json"` nor `ROOT / "package-lock.json"` exists | Both exist at repo root today |

**Class `TestRevalidateAuthBehavior`** (5 tests, skips only if `node` is absent or major version < 24; on this machine Node v24.19.0 runs all 5):
Uses the same `tempfile.TemporaryDirectory` + `.mts` + `subprocess.run(["node", ...], timeout=30, encoding="utf-8")` pattern as `TestSiteUrlBehavior`. Asserts `web/src/lib/revalidate-auth.ts` exists so tests fail cleanly on current code.

| Test | Input | Expected |
|---|---|---|
| `test_get_revalidate_secret_trims_valid_value` | `{"REVALIDATE_TOKEN": "  my-secret-token  "}` | `"my-secret-token"` |
| `test_get_revalidate_secret_treats_blank_as_null` | `{}`, `{"REVALIDATE_TOKEN": ""}`, `{"REVALIDATE_TOKEN": "   \t\n  "}` | `null` |
| `test_valid_token_matches_exact_secret` | `("my-secret-token", "my-secret-token")` | `true` |
| `test_invalid_token_same_and_different_lengths_return_false` | `("wrong-secret-tk", "my-secret-token")`, `("short", "my-secret-token")`, `("much-longer-token-value", "my-secret-token")`, `("รหัสลับไทย", "my-secret-token")` | `false` (no `RangeError`) |
| `test_null_or_empty_token_or_secret_returns_false` | `(null, "secret")`, `("", "secret")`, `("secret", "")` | `false` |

**Proof of failure**: Add the new tests first (before editing production code), run `uv run python -m unittest tests.test_extractor tests.test_web_hygiene -v`, and paste the failing test lines into `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **229 tests** (216 baseline + 13 new), all pass (`OK`). All 10 Node v24 behavior tests (`TestSiteUrlBehavior` + `TestRevalidateAuthBehavior`) must execute, not skip.

2. **Next.js lint & first-run build** (first confirm only `web/.env.example` exists in `web/`, no `.env`, `.env.local`, or `.env.production*`):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\web"
Get-ChildItem -Force -Filter ".env*" | Select-Object Name
npm run lint
npm run build
cd ..
```
Expected: `npm run lint` exits `0` (0 errors, 0 warnings), and `npm run build` exits `0` **on the very first invocation** with zero `SecurityFatalError`.

3. **Scope & em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='web/package.json web/src/lib/revalidate-auth.ts web/src/app/api/revalidate/route.ts src/extractor/gemini_client.py tests/test_extractor.py tests/test_generator.py tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.5-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.4 files (preserved intact) + Task 7.5 target paths + bookkeeping/spec files appear in `git status` / `git diff`.
- `package.json` and `package-lock.json` at repo root show as deleted (`D`).
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.5)

- `.mcp.json` and `.claude/mcp.json`: left untouched (local MCP config; user can decide separately whether to remove or reconfigure with a read-only token).
- Git-ignored local `node_modules/` at repo root: left untouched by git; user may delete manually if desired.
- `README.md` and `HANDOFF.md`: left untouched to preserve clean file separation from uncommitted Task 7.4 (test count and Next.js 16.4.6 notes can be refreshed in a later doc pass or before commit if requested).
- `web/src/app/sitemap.ts` revalidation and `web/src/lib/turso.ts` remaining `console.error(..., err)` calls (already logged in Task 7.4 Out of Scope).

## Needs the User (after Build & Review)

1. Review and approve `git commit` and `git push` covering Task 7.4 and Task 7.5 once Task 7.5 reaches `APPROVED`.
2. Optionally remove the git-ignored root `node_modules/` directory on disk after root `package.json` and `package-lock.json` are deleted.
3. Optionally remove or update `.mcp.json` / `.claude/mcp.json` if Turso MCP is no longer used.
