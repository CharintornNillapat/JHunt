# Build Report: Task 7.8 - Pre-Wired Anthropic (Claude Haiku 5.5) Provider Support (Opt-In, Disabled by Default) & HANDOFF Update

## Summary
- **Task ID**: 7.8
- **Status**: BUILT
- **Spec**: `workflow/stages/01_spec/output/task-7.8-spec.md`
- **Target**: Prepare opt-in Anthropic Messages API support (`claude-haiku-5-5` with optional `ANTHROPIC_IDEATION_MODEL` and `ANTHROPIC_FALLBACK_MODEL` overrides) across semantic filtering, batch extraction, and blueprint ideation while leaving `LLM_PROVIDER=gemini` as the untouched default, update `.env.example` and git-excluded `HANDOFF.md`, add 12 hermetic unit tests in `tests/test_anthropic_client.py` plus env blanking in `tests/test_cli.py`, and verify `269/269` tests with zero `U+2014` em dashes.

---

## 1. Deliverables & Created / Modified Files

### 1.1 `src/extractor/anthropic_client.py` (New)
- Added zero-dependency Messages API client (`ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages"`, `ANTHROPIC_VERSION = "2023-06-01"`, `DEFAULT_ANTHROPIC_MODEL = "claude-haiku-5-5"`, `ANTHROPIC_TRANSIENT_STATUS_CODES = {429, 500, 502, 503, 504, 529}`) using existing `requests` and `pydantic.TypeAdapter`.
- Implemented `get_llm_provider`, `get_anthropic_model`, `get_anthropic_fallback_model`, `AnthropicAPIError`, `is_anthropic_transient_error` (rejects `ValidationError`, inspects only HTTP status codes and `TimeoutError`/`requests.exceptions.Timeout`/`httpx.TimeoutException`, never scans error strings for digits), `_redact_secret`, and `AnthropicClient.generate_structured`.
- Wrapped `list[Model]` schemas inside an object property `items` for Anthropic forced `tool_use` compatibility and validated responses via `TypeAdapter(schema).validate_python(...)` with immediate abort on non-transient/validation errors, retry backoff + fallback model switch on `503`/`504`/`529`, circuit breaker raising `DailyQuotaExhaustedError`, and secret redaction across logs.

### 1.2 `src/extractor/gemini_client.py` & `src/generator/ideation_engine.py` (Edited)
- Extended `BaseGeminiService.__init__` with optional `provider`, `anthropic_api_key`, `anthropic_model`, and `anthropic_client` parameters, resolving `self.provider = get_llm_provider(provider)` while keeping `client is not _UNSET` mock/offline injection untouched.
- Updated `BaseGeminiService._generate` to dispatch via `AnthropicClient.generate_structured(...)` when `self.provider == "anthropic"` and execute the unchanged Gemini SDK path otherwise.
- Added `IdeationEngine.__init__` forwarding to `BaseGeminiService.__init__` and applying `get_anthropic_model(task="ideation")` when `provider == "anthropic"` without an explicit `anthropic_model`, plus provider-aware fallback logging.

### 1.3 `gemini_filter.py` & `main.py` (Edited)
- Added `_call_anthropic` and updated `filter_semantically` in `gemini_filter.py` to support `llm_provider == "anthropic"` (missing key or API failure fails open keeping all jobs) while sharing the 40-job batching loop and keeping the Gemini path untouched by default.
- Updated `main.py` `get_config()` to expose `llm_provider`, `anthropic_api_key`, `anthropic_model`, and `anthropic_ideation_model`, and wired them into `IdeationEngine` (`run_analyze_pipeline`, `run_full_pipeline`) and `GeminiExtractor` (`run_full_pipeline`).

### 1.4 `.env.example` & `HANDOFF.md` (Edited)
- Documented `LLM_PROVIDER=gemini` (default) and commented optional Anthropic env vars (`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_IDEATION_MODEL`, `ANTHROPIC_FALLBACK_MODEL`) in `.env.example`.
- Updated git-excluded `HANDOFF.md` (`Last updated: November 30, 2026`) with baseline commit `1ee0d72` status, Turso & live Vercel state (`https://web-sepia-eta-i4h49viwbb.vercel.app/`), Task 7.8 pre-wiring summary, step-by-step Claude Haiku 5.5 activation instructions, and 2026-11-30 audit open items (`JobsDBScraper` 403, `BlognoneScraper` residential-only, `JobThaiScraper` noise/caps, Gemini 504). Zero `U+2014` em dashes.

### 1.5 Tests & Bookkeeping
- Updated `tests/test_cli.py:169` `@patch.dict` to also blank `LLM_PROVIDER` and `ANTHROPIC_API_KEY`.
- Created `tests/test_anthropic_client.py` with all 12 hermetic tests specified in Section 6.2.
- Updated `docs/contexts/task-ledger.md` with Task 7.8 under Phase 7 and generated this build report.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_anthropic_client -v` after creating `tests/test_anthropic_client.py` and before adding production code:

```text
test_anthropic_client (unittest.loader._FailedTest.test_anthropic_client) ... ERROR

======================================================================
ERROR: test_anthropic_client (unittest.loader._FailedTest.test_anthropic_client)
----------------------------------------------------------------------
ImportError: Failed to import test module: test_anthropic_client
Traceback (most recent call last):
  File "C:\Users\MRmar\AppData\Roaming\uv\python\cpython-3.14-windows-x86_64-none\Lib\unittest\loader.py", line 141, in loadTestsFromName
    module = __import__(module_name)
  File "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\tests\test_anthropic_client.py", line 15, in <module>
    from src.extractor.anthropic_client import (
    ...<8 lines>...
    )
ModuleNotFoundError: No module named 'src.extractor.anthropic_client'


----------------------------------------------------------------------
Ran 1 test in 0.000s

FAILED (errors=1)
```

---

## 3. Verification & Quality Gates

### 3.1 Python Hermetic Test Suite
- Cleared environment variables before running: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_ENABLED`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_IDEATION_MODEL`, `ANTHROPIC_FALLBACK_MODEL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- Targeted suite `uv run python -m unittest tests.test_anthropic_client -v`: **Ran 12 tests in 0.048s - OK**.
- Full repository suite `uv run python -m unittest discover tests`: **Ran 269 tests - OK** (257 baseline + 12 new Task 7.8 tests; re-verified after final bookkeeping edits).

### 3.2 Scope, `HANDOFF.md` & Em Dash Scan
- `git diff --stat` and `git status --porcelain --untracked-files=all` contain only Task 7.8 allowed target paths + bookkeeping/spec files (`src/extractor/anthropic_client.py`, `tests/test_anthropic_client.py`, `workflow/stages/01_spec/output/task-7.8-spec.md`), plus `HANDOFF.md` (git-excluded via `.git/info/exclude`).
- Zero changes to `.github/workflows/scraper_cron.yml`, `requirements.txt`, `requirements.lock`, `web/`, or `AGENTS.md`.
- Em dash (`U+2014`) count across all 12 Task 7.8 target, test, spec, handoff, and bookkeeping files: `0` everywhere.

---

## 4. What Was NOT Verified
- Live Anthropic Messages API requests with a real `ANTHROPIC_API_KEY` or live verification of `claude-haiku-5-5` / `claude-sonnet-5-5` model IDs in Anthropic Console.
- Live pipeline execution (`python main.py run|alert|analyze`), live Gemini API calls, live Turso writes, live Telegram alerts, or CI `.github/workflows/scraper_cron.yml` execution.
- `web/` lint/build (no `web/` files were modified in Task 7.8).
