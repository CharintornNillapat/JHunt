# Task 7.8 Review Report: Pre-Wired Anthropic (Claude Haiku 5.5) Provider Support (Opt-In, Disabled by Default) & HANDOFF Update

- **Task ID**: 7.8
- **Date**: 2026-11-30
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - New: `src/extractor/anthropic_client.py`, `tests/test_anthropic_client.py`
  - Modified: `src/extractor/gemini_client.py`, `src/generator/ideation_engine.py`, `gemini_filter.py`, `main.py`, `.env.example`, `HANDOFF.md` (git-excluded via `.git/info/exclude:10`), `tests/test_cli.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.8 adds opt-in, zero-dependency Anthropic Messages API (`claude-haiku-5-5`, with optional `ANTHROPIC_IDEATION_MODEL` and `ANTHROPIC_FALLBACK_MODEL` overrides) support across semantic filtering (`gemini_filter.py`), batch skill extraction (`BaseGeminiService` / `GeminiExtractor`), and blueprint ideation (`IdeationEngine`), while keeping `LLM_PROVIDER=gemini` as the untouched default. It also refreshes `HANDOFF.md` with current post-7.7 production state, step-by-step Haiku 5.5 activation instructions, and 2026-11-30 scraper audit items, and adds 12 hermetic tests in `tests/test_anthropic_client.py` (bringing the suite to 269/269). All independent verification gates pass with zero blocking issues.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` across all Task 7.8 target and bookkeeping paths.
- All tracked/new target paths returned exit code `1` (not ignored).
- `HANDOFF.md` returned exit code `0`: `.git/info/exclude:10:HANDOFF.md`. Because `git diff` cannot show ignored files, `HANDOFF.md` was read in full directly from disk and verified for content accuracy, Haiku 5.5 activation steps, and 0 em dashes.

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` contain only allowed Task 7.8 target paths, bookkeeping files (`docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`), and `workflow/stages/01_spec/output/task-7.8-spec.md`.
- Zero changes to `.github/workflows/scraper_cron.yml`, `requirements.txt`, `requirements.lock`, `web/`, or `AGENTS.md`.

### Deliverable & Invariant Checks
- **Default Provider Unchanged (`LLM_PROVIDER=gemini`)**: `get_llm_provider()` (`src/extractor/anthropic_client.py:42-55`) resolves unset, blank, whitespace, `"gemini"`, and unknown values to `"gemini"`. When `LLM_PROVIDER` is not `"anthropic"`, zero Anthropic code paths execute and existing Gemini free-tier behavior is 100% preserved.
- **`src/extractor/anthropic_client.py:1-319`**:
  - Zero new dependencies (uses pinned `requests` + `pydantic.TypeAdapter`, optional `httpx`). Never imports `main`.
  - `get_anthropic_model(task="ideation")` checks `ANTHROPIC_IDEATION_MODEL` first, then `ANTHROPIC_MODEL`, then `DEFAULT_ANTHROPIC_MODEL` (`claude-haiku-5-5`); `get_anthropic_fallback_model()` returns trimmed `ANTHROPIC_FALLBACK_MODEL` or `None`.
  - `_prepare_tool_schema` wraps `list[Model]` inside `{"type": "object", "properties": {"items": ...}, "required": ["items"]}` and unwraps `tool_input["items"]` before validating with `TypeAdapter(schema).validate_python(...)`; single `BaseModel` schemas use `model_json_schema()` directly.
  - `is_anthropic_transient_error` rejects `ValidationError` immediately, classifies structurally by HTTP status code (`429, 500, 502, 503, 504, 529`) or timeout exception types (`TimeoutError`, `requests.exceptions.Timeout`, `httpx.TimeoutException`), and never searches `str(err)` for digits.
  - Retries up to `MAX_RETRIES=4` with exponential backoff + jitter, switches to `self.fallback_model` on `503`/`504`/`529`, enforces `DEFAULT_OVERALL_DEADLINE=75.0`, opens circuit breaker after `CIRCUIT_BREAK_AFTER=3`, fails open (`None`) when `api_key` is blank/missing, and redacts `self.api_key` via `_redact_secret` so `x-api-key` / `ANTHROPIC_API_KEY` never leaks to logs.
- **`src/extractor/gemini_client.py:21-25,209-290` & `src/generator/ideation_engine.py:15-16,391-437`**:
  - Preserves existing `client is not _UNSET` injection path untouched.
  - Routes `provider == "anthropic"` through `AnthropicClient.generate_structured(...)` with `IdeationEngine` resolving `get_anthropic_model(task="ideation")` when no explicit `anthropic_model` is provided, and updates fallback log to name `self.provider`.
- **`gemini_filter.py:19-23,106-190` & `main.py:35,92-95,315-317,423-425,451-453`**:
  - Adds `_call_anthropic` with fail-open `try/except`, keeps 40-job batching (`BATCH_SIZE = 40`), fails open when `ANTHROPIC_API_KEY` is blank or API fails, and preserves the Gemini path untouched by default.
  - `main.py:get_config()` exposes `llm_provider`, `anthropic_api_key`, `anthropic_model`, and `anthropic_ideation_model` and wires them into `GeminiExtractor` and `IdeationEngine`.
- **`.env.example:29-36` & `HANDOFF.md` (read directly from disk)**:
  - `.env.example` documents `LLM_PROVIDER=gemini` default and commented Anthropic env vars.
  - `HANDOFF.md` accurately reflects baseline `1ee0d72`, live Turso/Vercel state (`https://web-sepia-eta-i4h49viwbb.vercel.app/`), uncommitted Task 7.8 pre-wiring, step-by-step Claude Haiku 5.5 activation instructions (including wiring `.github/workflows/scraper_cron.yml` later with user approval), and 2026-11-30 scraper/Gemini audit open items.
- **`docs/contexts/task-ledger.md:153`**: Task 7.8 added and ticked under Phase 7.

### Root Cause & Test Validity (`tests/test_anthropic_client.py`, `tests/test_cli.py`)
- `tests/test_cli.py:169-178` blanks `LLM_PROVIDER` and `ANTHROPIC_API_KEY` alongside existing credentials.
- All 12 tests in `tests/test_anthropic_client.py:103-450` are 100% hermetic (mocked `requests.Session.post`, patched `time.sleep`, blanked env vars, zero network calls) and fail on pre-Task-7.8 code:
  - Config & routing (`test_get_llm_provider_*`, `test_get_anthropic_model_*`) -> depend on `src/extractor/anthropic_client.py:42-77`.
  - Tool-use single & wrapped list parsing (`test_anthropic_client_parses_*`) -> depend on `src/extractor/anthropic_client.py:124-280`.
  - Retry, fallback, non-retry, ValidationError abort, fail-open, and key redaction -> depend on `src/extractor/anthropic_client.py:80-121,195-319`.
  - Integration routing (`GeminiExtractor`, `IdeationEngine`, `filter_semantically`) -> depend on `src/extractor/gemini_client.py:238-290`, `src/generator/ideation_engine.py:391-437`, and `gemini_filter.py:106-165`.

---

## 3. Verification & Quality Gates

### Python Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_ENABLED`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_IDEATION_MODEL`, `ANTHROPIC_FALLBACK_MODEL`, `TELEGRAM_BOT_TOKEN`, and `TELEGRAM_CHAT_ID` before running.
- `uv run python -m unittest tests.test_anthropic_client -v`: **12 / 12 passed** in `0.041s` (`OK`).
- `uv run python -m unittest discover tests`: **269 / 269 passed** in `18.716s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Not applicable (zero `web/` files modified in Task 7.8).

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 12 Task 7.8 target, test, spec, handoff, and bookkeeping files (including git-excluded `HANDOFF.md`).

---

## 4. What Was NOT Verified

- Live Anthropic Messages API requests with a real `ANTHROPIC_API_KEY` or live model ID verification (`claude-haiku-5-5` / `claude-sonnet-5-5`) in Anthropic Console.
- Live pipeline execution, live Gemini/Turso/Telegram calls, or `.github/workflows/scraper_cron.yml` CI runs.

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, spec requirements, ignored-target (`HANDOFF.md`) checks, scope checks, security redaction checks, and repo invariants passed with zero blocking defects.

---

## 6. Rule Candidates

None
