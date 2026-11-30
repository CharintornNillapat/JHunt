# Task 7.8 Spec: Pre-Wired Anthropic (Claude Haiku 5.5) Provider Support (Opt-In, Disabled by Default) & HANDOFF Update

## 1. Metadata & References

- **Task ID**: 7.8
- **Date**: 2026-11-30
- **Baseline**: Commit `1ee0d72` (clean working tree; Tasks 7.4 through 7.7 committed). Baseline hermetic test suite: 257 tests passing (`uv run python -m unittest discover tests`).
- **User Authorization**: User requested preparing Claude Haiku 5.5 support in advance (kept inactive by default with `LLM_PROVIDER=gemini`) and updating `HANDOFF.md` so everything is ready for review and activation later.
- **Target paths for Task 7.8** (the complete allowed list):
  - New: `src/extractor/anthropic_client.py`, `tests/test_anthropic_client.py`
  - Edit: `src/extractor/gemini_client.py`, `src/generator/ideation_engine.py`, `gemini_filter.py`, `main.py`, `.env.example`, `HANDOFF.md`, `tests/test_cli.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` that 8 of 9 target paths are tracked/not ignored, and `HANDOFF.md` is git-excluded via `.git/info/exclude:10:HANDOFF.md`. Per Stage 03 Step 0, Reviewer MUST read `HANDOFF.md` directly from disk and verify 0 em dashes.
- **Skills**: `antislop`, `antislop-code`, `antislop-copywriting`. No `web/` files are modified in Task 7.8.

## 2. Goal

Add opt-in, zero-dependency Anthropic Messages API (`claude-haiku-5-5` with optional `ANTHROPIC_IDEATION_MODEL` override) support across semantic filtering, batch skill extraction, and blueprint ideation while keeping `LLM_PROVIDER=gemini` as the untouched default, and update `HANDOFF.md` with current post-7.7 status and activation steps.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.8 (including `HANDOFF.md` and `.env.example`) must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Zero new dependencies**: Use `requests` (already pinned in `requirements.txt` and `requirements.lock`) to call the Anthropic Messages API (`https://api.anthropic.com/v1/messages`, `anthropic-version: 2023-06-01`) with forced tool-use JSON schemas. Do not modify `requirements.txt`, `requirements.lock`, `web/`, `.github/workflows/scraper_cron.yml`, or `AGENTS.md`.
- **Default unchanged (100% Free Tier)**: Default `LLM_PROVIDER` remains `"gemini"`. When `LLM_PROVIDER` is unset, blank, or `"gemini"`, zero Anthropic code paths execute and existing Gemini behavior and free-tier budgets are 100% preserved.
- **Repository invariants**:
  - Empty or whitespace environment variables count as unset (`(os.getenv("X") or "").strip()`). Never import `main` from `src/`.
  - Fail open: missing/blank `ANTHROPIC_API_KEY`, HTTP errors, or invalid JSON never crash the pipeline; `filter_semantically` keeps all jobs on failure; `IdeationEngine` falls back to its curated archetype; `GeminiExtractor` returns `{}`.
  - Batching preserved: semantic filter stays at 40 jobs/batch (`gemini_filter.py:23`), extraction stays at 15 jobs/batch (`llm_extractor.py:106`).
  - Transient error classification: classify by HTTP status code (`429, 500, 502, 503, 504, 529`) or timeout exception type (`TimeoutError`, `requests.exceptions.Timeout`, `httpx.TimeoutException`), NEVER by searching `str(e)` for digits.
  - Validate every LLM response with Pydantic at the boundary.
  - Security: never log `ANTHROPIC_API_KEY`, `x-api-key` headers, or raw request headers; redact key values if echoed in error strings.
  - Tests: 100% hermetic, zero network calls, `time.sleep` mocked, and `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_*`, `LLM_PROVIDER` blanked.
  - Windows & text: use `pathlib.Path` and `encoding="utf-8"`.

## 4. Current Behavior (Evidence)

1. **Gemini-only LLM clients across all 3 stages**:
   - `main.py:82-92` (`get_config`) only reads `GEMINI_ENABLED`, `GEMINI_API_KEY`, and `GEMINI_MODEL`.
   - `main.py:307-310,412-415,437-440` instantiates `GeminiExtractor` and `IdeationEngine` with Gemini credentials only.
   - `src/extractor/gemini_client.py:191-316` (`BaseGeminiService`) exclusively constructs `google.genai.Client` and calls `self.client.models.generate_content(...)`.
   - `gemini_filter.py:101-155` (`filter_semantically`) exclusively constructs `google.genai.Client` and calls `_call_gemini(...)`.
2. **Configuration & Handoff state**:
   - `.env.example:19-27` documents only Gemini settings and has no Anthropic variables or activation notes.
   - `HANDOFF.md:10-79` is stale from Task 7.4 (still cites commit `b6ddb3c`, uncommitted Task 7.4, missing `SITE_URL` history, and Next.js 16.4.0 warning). It does not reflect commit `1ee0d72` (Tasks 7.4-7.7), live Vercel URL `https://web-sepia-eta-i4h49viwbb.vercel.app/`, cleaned Turso state, Task 7.8 Haiku 5.5 readiness, or today's scraper findings (JobsDB 403, Blognone residential-only 200, JobThai noise).

## 5. Proposed Changes

### 5.1 New `src/extractor/anthropic_client.py`

Create a zero-dependency Anthropic Messages API client module using `requests` and `pydantic.TypeAdapter`:

- **Constants**:
  ```python
  ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages"
  ANTHROPIC_VERSION = "2023-06-01"
  DEFAULT_ANTHROPIC_MODEL = "claude-haiku-5-5"
  DEFAULT_ANTHROPIC_MAX_TOKENS = 4096
  DEFAULT_ANTHROPIC_TIMEOUT_S = 30.0
  ANTHROPIC_TRANSIENT_STATUS_CODES = frozenset({429, 500, 502, 503, 504, 529})
  DEFAULT_RATE_LIMIT_DELAY = 1.0
  MAX_RETRIES = 4
  INITIAL_BACKOFF = 2.0
  DEFAULT_OVERALL_DEADLINE = 75.0
  CIRCUIT_BREAK_AFTER = 3
  ```
- **Config & Provider Helpers** (pure env helpers; blank/whitespace counts as unset):
  ```python
  def get_llm_provider(explicit_provider: Optional[str] = None) -> str
  def get_anthropic_model(task: str = "default", explicit_model: Optional[str] = None) -> str
  def get_anthropic_fallback_model() -> Optional[str]
  ```
  - `get_llm_provider`: resolves `(explicit_provider or os.getenv("LLM_PROVIDER") or "gemini").strip().lower()`. Returns `"anthropic"` only when explicitly `"anthropic"`; returns `"gemini"` for `"gemini"`, unset, blank, or unknown (logging a warning on unknown non-empty values).
  - `get_anthropic_model`: if `explicit_model` non-empty returns it; when `task == "ideation"` checks `(os.getenv("ANTHROPIC_IDEATION_MODEL") or "").strip()` first, then `(os.getenv("ANTHROPIC_MODEL") or "").strip()`, then `DEFAULT_ANTHROPIC_MODEL`.
  - `get_anthropic_fallback_model`: returns `(os.getenv("ANTHROPIC_FALLBACK_MODEL") or "").strip() or None`.
- **Error Classification**:
  ```python
  class AnthropicAPIError(Exception):
      def __init__(self, status_code: int, message: str, error_type: Optional[str] = None)

  def is_anthropic_transient_error(err: Any) -> bool
  ```
  - Rejects `ValidationError` immediately (`False`).
  - Extracts `status_code` structurally (`getattr(err, "status_code", None)` or `getattr(getattr(err, "response", None), "status_code", None)`, rejecting `bool`). If present, returns `status_code in ANTHROPIC_TRANSIENT_STATUS_CODES` (`429, 500, 502, 503, 504, 529`).
  - Returns `True` for `TimeoutError`, `requests.exceptions.Timeout`, or `httpx.TimeoutException` (if `httpx` is importable).
  - Never scans `str(err)` for digits.
- **Client Class**:
  ```python
  class AnthropicClient:
      def __init__(
          self,
          api_key: Any = _UNSET,
          model: Optional[str] = None,
          fallback_model: Optional[str] = None,
          rate_limit_delay: float = DEFAULT_RATE_LIMIT_DELAY,
          timeout_s: float = DEFAULT_ANTHROPIC_TIMEOUT_S,
          session: Any = None,
      )

      def generate_structured(
          self,
          *,
          user_prompt: str,
          system_instruction: str,
          schema: type[R],
          tool_name: str,
          temperature: float = 0.1,
          max_tokens: int = DEFAULT_ANTHROPIC_MAX_TOKENS,
      ) -> Optional[R]
  ```
  - **Fail-open & Circuit Breaker**: returns `None` immediately when `not self.api_key`. Raises `DailyQuotaExhaustedError` (imported lazily from `src.extractor.gemini_client` inside `generate_structured` to avoid circular imports) if `self._consecutive_failures >= CIRCUIT_BREAK_AFTER`.
  - **Schema wrapping for Anthropic tool-use**:
    - Anthropic Messages API requires tool `input_schema` to have top-level `"type": "object"`.
    - When `schema` is a `list[Model]` (`typing.get_origin(schema) is list`), wrap `input_schema = {"type": "object", "properties": {"items": TypeAdapter(schema).json_schema()}, "required": ["items"]}` and unwrap `tool_input["items"]` before validating via `TypeAdapter(schema).validate_python(...)`.
    - When `schema` is a `BaseModel` subclass (e.g. `ProjectIdeaSpec`), use `schema.model_json_schema()` directly and validate `tool_input` via `TypeAdapter(schema).validate_python(...)`.
  - **HTTP Request**: POST JSON to `ANTHROPIC_MESSAGES_URL` with headers `{"x-api-key": self.api_key, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json"}` and `tool_choice: {"type": "tool", "name": tool_name}`.
  - **Response & Error Handling**:
    - Non-2xx status raises `AnthropicAPIError(status_code=resp.status_code, ...)` (redacting `self.api_key` from any logged message).
    - Transient errors (`429, 500, 502, 503, 504, 529` or timeout) retry up to `MAX_RETRIES` with exponential backoff + jitter (switching to `self.fallback_model` on `503`/`504`/`529` if configured, and aborting if `elapsed + sleep_s >= DEFAULT_OVERALL_DEADLINE`).
    - Non-transient errors (`400`, `401`, `403`, `404`, `ValidationError`) abort immediately without retry.
    - Parses the first `content` block with `type == "tool_use"` and `name == tool_name`, validates with Pydantic, resets `_consecutive_failures = 0`, and returns the validated model/list.

### 5.2 `src/extractor/gemini_client.py`

- Extend `BaseGeminiService.__init__` with backwards-compatible optional parameters:
  ```python
  provider: Optional[str] = None,
  anthropic_api_key: Any = _UNSET,
  anthropic_model: Optional[str] = None,
  anthropic_client: Any = _UNSET,
  ```
- Resolve `self.provider = get_llm_provider(provider)`.
- Preserve existing behavior whenever `client is not _UNSET` (so existing unit tests injecting `client=mock_client` or `client=None` are 100% unaffected!).
- When `client is _UNSET` and `self.provider == "anthropic"`:
  - If `anthropic_client is not _UNSET`: `self.client = anthropic_client`.
  - Else instantiate `AnthropicClient(api_key=..., model=anthropic_model or get_anthropic_model(), rate_limit_delay=rate_limit_delay)` if key is non-empty, else `self.client = None`.
  - Set `self.model = self.model_name = resolved_anthropic_model`.
- In `BaseGeminiService._generate(self, contents, config, schema)`:
  - If `self.provider == "anthropic"` and `hasattr(self.client, "generate_structured")`:
    - Call `self.client.generate_structured(user_prompt=contents, system_instruction=getattr(config, "system_instruction", "") or "", schema=schema, tool_name=f"emit_{type(self).__name__.lower()}", temperature=getattr(config, "temperature", 0.1) if getattr(config, "temperature", None) is not None else 0.1)` and return the result.
  - Otherwise execute the exact existing Gemini path unchanged.

### 5.3 `src/generator/ideation_engine.py`

- Add a thin `IdeationEngine.__init__` forwarding all arguments to `super().__init__(...)` that resolves `anthropic_model = anthropic_model or get_anthropic_model(task="ideation")` when `get_llm_provider(provider) == "anthropic"`.
- Update the warning message at `ideation_engine.py:408` to name `self.provider` (e.g. `f"[IdeationEngine] No {self.provider} API client configured; using curated archetype spec."`).

### 5.4 `gemini_filter.py`

- Add `_call_anthropic(client: AnthropicClient, batch_payload: List[Dict[str, Any]], model: str) -> Optional[List[JobVerdict]]` calling `client.generate_structured(user_prompt=json.dumps(batch_payload, ensure_ascii=False, indent=1), system_instruction=PROMPT_HEADER, schema=list[JobVerdict], tool_name="score_jobs", temperature=0.0)` wrapped in fail-open `try/except`.
- In `filter_semantically(jobs, config)`:
  - Resolve `provider = get_llm_provider(config.get("llm_provider"))`.
  - When `provider == "anthropic"`:
    - Read `api_key = (config.get("anthropic_api_key") or os.getenv("ANTHROPIC_API_KEY") or "").strip()`.
    - If empty: log info and fail-open (return `jobs` unchanged).
    - Resolve `model = get_anthropic_model(explicit_model=config.get("anthropic_model"))`, instantiate `AnthropicClient(api_key=api_key, model=model, rate_limit_delay=0.0)`, and score in batches of `BATCH_SIZE = 40` with `BATCH_DELAY` between batches (exact same verdict/fail-open loop as Gemini).
  - When `provider == "gemini"` (default): exact existing Gemini code path unchanged.

### 5.5 `main.py`

- In `get_config()`: add:
  - `"llm_provider": get_llm_provider()`
  - `"anthropic_api_key": (os.getenv("ANTHROPIC_API_KEY") or "").strip()`
  - `"anthropic_model": get_anthropic_model()`
  - `"anthropic_ideation_model": get_anthropic_model(task="ideation")`
- Pass `provider=config.get("llm_provider")`, `anthropic_api_key=config.get("anthropic_api_key")`, `anthropic_model=config.get("anthropic_model")` to `GeminiExtractor(...)` (`main.py:412`) and `anthropic_model=config.get("anthropic_ideation_model")` to `IdeationEngine(...)` (`main.py:307,437`).

### 5.6 `.env.example` and `HANDOFF.md`

- **`.env.example`**:
  - Add a new section `# LLM Provider & Anthropic (optional, disabled by default)` with:
    - `LLM_PROVIDER=gemini` (default; set to `anthropic` only when activating Claude)
    - `# ANTHROPIC_API_KEY=`
    - `# ANTHROPIC_MODEL=claude-haiku-5-5` (note: verify latest model ID in Anthropic Console before enabling)
    - `# ANTHROPIC_IDEATION_MODEL=` (optional override for Blueprint generation only, e.g. `claude-sonnet-5-5`)
    - `# ANTHROPIC_FALLBACK_MODEL=` (optional fallback on 503/504/529)
- **`HANDOFF.md`** (zero em dashes; keep clean Markdown structure):
  - Update `Last updated: November 30, 2026`.
  - **Current Status**:
    - Committed through Tasks 7.4 - 7.7 (`1ee0d72`): web URL/log hygiene, Next.js 16.4.6, `/api/revalidate` hardening, structural Gemini error classification, broader Entry-level (0-2 yrs) pipeline & blueprint rotation/dedupe, and web analytics 0% chart fix.
    - Production state (per 2026-11-30 Ops & QA updates): Turso cleaned (4+1 Blueprints, 921 `skills_extracted`), live Vercel dashboard deployed at `https://web-sepia-eta-i4h49viwbb.vercel.app/`, GitHub secrets `SITE_URL`, `SEARCH_KEYWORDS`, and `TITLE_FILTER` updated.
    - Task 7.8 (Anthropic `claude-haiku-5-5` pre-wiring) sits uncommitted in working tree (`LLM_PROVIDER=gemini` by default), awaiting user commit/push.
  - **How to Enable Claude Haiku 5.5 (Step-by-Step)**:
    1. Verify exact model IDs (`claude-haiku-5-5`, and optionally `claude-sonnet-5-5` for Blueprints) in Anthropic Console and generate an API key.
    2. Add GitHub Actions secrets: `ANTHROPIC_API_KEY`, `LLM_PROVIDER=anthropic`, `ANTHROPIC_MODEL=claude-haiku-5-5`, and optionally `ANTHROPIC_IDEATION_MODEL=claude-sonnet-5-5` (and for local `.env`, set the same vars).
    3. Wire `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_IDEATION_MODEL`, `ANTHROPIC_FALLBACK_MODEL` into `.github/workflows/scraper_cron.yml` Step 6 `env:` (kept untouched in Task 7.8 per AGENTS.md).
    4. Run a smoke test or trigger CI once approved.
  - **Known Open Items (from 2026-11-30 Audit)**:
    - `JobsDBScraper` returns 403 Cloudflare WAF on both GitHub Actions and local residential IP (do not bypass; disable from default CI).
    - `BlognoneScraper` returns 403 on GitHub Actions datacenter IP but 200 OK on local residential IP (plan `--sources` CLI flag + local OpenBot routine).
    - `JobThaiScraper` returns 200 OK on CI and local, but needs industrial-engineer noise filtering (`mechanical`, `electrical`, `process`, `maintenance`, etc.), pre-parse ID dedupe, and `MAX_DETAIL_FETCHES` cap.
    - Gemini free tier occasionally returns 504 during peak hours (handled via fallback to `gemini-2.5-flash` or future switch to Haiku 5.5).

### 5.7 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.8 entry under Phase 7 and tick only after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.8 proof-of-failure output, changed files, test count, and verification output.

## 6. Hermetic Test Plan

1. Update `tests/test_cli.py:169` `@patch.dict("os.environ", ...)` to also blank `"LLM_PROVIDER": ""` and `"ANTHROPIC_API_KEY": ""`.
2. Create `tests/test_anthropic_client.py` (12 hermetic unit tests; zero network, `time.sleep` patched, `requests.Session.post` mocked, env vars blanked):

| Test Name | Asserts | Fails on current code because |
|---|---|---|
| `test_get_llm_provider_defaults_to_gemini_on_unset_blank_or_unknown` | Unset, `""`, `"   "`, `"gemini"`, and `"unknown"` all return `"gemini"`; `"ANTHROPIC"` / `" anthropic "` return `"anthropic"` | `src/extractor/anthropic_client.py` does not exist |
| `test_get_anthropic_model_supports_ideation_override` | Default returns `"claude-haiku-5-5"`; `ANTHROPIC_MODEL` overrides default; `ANTHROPIC_IDEATION_MODEL` overrides `task="ideation"` only while `task="default"` keeps `ANTHROPIC_MODEL` | Helper does not exist |
| `test_anthropic_client_parses_single_model_tool_use_response` | Sends `x-api-key`, `anthropic-version: 2023-06-01`, `tool_choice`, and `ProjectIdeaSpec` JSON schema; parses `tool_use` block into validated `ProjectIdeaSpec` | Client does not exist |
| `test_anthropic_client_parses_list_model_wrapped_tool_use_response` | Wraps `list[BatchExtractedJob]` inside top-level `type: "object"` with `items` property; unwraps and validates `tool_use.input["items"]` into `list[BatchExtractedJob]` | Client does not exist |
| `test_anthropic_client_retries_on_transient_status_codes_429_529_500_and_timeout` | Retries on HTTP `429`, `529`, `500`, and `requests.exceptions.Timeout` (with `time.sleep` mocked) and succeeds on subsequent `200`; switches to `fallback_model` on `529` | Client does not exist |
| `test_anthropic_client_does_not_retry_on_400_401_or_digit_in_error_text` | Aborts after 1 call on HTTP `400`/`401` and `is_anthropic_transient_error(ValueError("Salary 529 THB"))` is `False` | Classifier does not exist |
| `test_anthropic_client_aborts_without_retry_on_pydantic_validation_error` | Malformed `tool_use` input failing Pydantic validation returns `None` after 1 call with 0 sleeps | Client does not exist |
| `test_anthropic_client_fails_open_when_api_key_missing_or_blank` | Blank/whitespace `api_key` returns `None` without calling `session.post` | Client does not exist |
| `test_anthropic_client_redacts_api_key_from_error_logs` | When an error echoes the secret key, logged warnings/errors never contain the raw `sk-ant-test-secret` string | Client does not exist |
| `test_gemini_extractor_routes_to_anthropic_when_provider_is_anthropic` | With `provider="anthropic"` and mocked `AnthropicClient`, `GeminiExtractor.extract_batch` routes via `generate_structured` and returns validated `ExtractedJob` dict | `BaseGeminiService` only supports Gemini |
| `test_ideation_engine_routes_to_anthropic_with_ideation_model_override_and_fallback` | Uses `ANTHROPIC_IDEATION_MODEL` when `provider="anthropic"`, returns LLM spec on success, and falls back to curated archetype when `ANTHROPIC_API_KEY` is blank | `IdeationEngine` only supports Gemini |
| `test_filter_semantically_supports_anthropic_provider_and_fails_open` | With `llm_provider="anthropic"`, scores batch of jobs via `AnthropicClient` and drops low-score jobs; fails open (keeps all jobs) when `ANTHROPIC_API_KEY` is blank or API fails | `gemini_filter.py` only supports Gemini |

**Proof of failure**: Create `tests/test_anthropic_client.py` first (before editing production code), run `uv run python -m unittest tests.test_anthropic_client -v`, and paste the failing output into `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python hermetic test suite** (with all credentials and provider env vars blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','GEMINI_MODEL','GEMINI_ENABLED','LLM_PROVIDER','ANTHROPIC_API_KEY','ANTHROPIC_MODEL','ANTHROPIC_IDEATION_MODEL','ANTHROPIC_FALLBACK_MODEL','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **269 tests** (257 baseline + 12 new), all pass (`OK`).

2. **Scope, `HANDOFF.md`, and em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='src/extractor/anthropic_client.py src/extractor/gemini_client.py src/generator/ideation_engine.py gemini_filter.py main.py .env.example HANDOFF.md tests/test_anthropic_client.py tests/test_cli.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.8-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.8 target paths + bookkeeping/spec files appear in `git diff --stat` / `git status` (`HANDOFF.md` is git-excluded and verified directly on disk).
- `.github/workflows/scraper_cron.yml`, `requirements.txt`, `requirements.lock`, and `web/` are untouched.
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.8)

- `.github/workflows/scraper_cron.yml` (protected by AGENTS.md; user adds Anthropic env vars when ready to activate).
- `src/generator/markdown_exporter.py` provenance label formatting (remains `"llm"` / `"fallback"`).
- `--sources` CLI option, JobThai industrial-engineer filter, and Blognone local OpenBot routine (documented in `HANDOFF.md` as next candidate tasks).

## Needs the User (after Build & Review)

1. Review and approve `git commit` and `git push` for Task 7.8 once Stage 03 Review reaches `APPROVED`.
2. When ready to switch from Gemini to Claude Haiku 5.5:
   - Verify exact Anthropic model IDs (`claude-haiku-5-5` / `claude-sonnet-5-5`) in Anthropic Console and create an API key.
   - Add GitHub Secrets (`ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `ANTHROPIC_MODEL`, and optionally `ANTHROPIC_IDEATION_MODEL`).
   - Approve adding those env lines to `.github/workflows/scraper_cron.yml` Step 6:
     ```yaml
     LLM_PROVIDER: ${{ secrets.LLM_PROVIDER }}
     ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
     ANTHROPIC_MODEL: ${{ secrets.ANTHROPIC_MODEL }}
     ANTHROPIC_IDEATION_MODEL: ${{ secrets.ANTHROPIC_IDEATION_MODEL }}
     ```
