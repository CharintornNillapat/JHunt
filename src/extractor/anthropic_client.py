# src/extractor/anthropic_client.py
"""
Opt-in Anthropic Messages API client for JHunt (Claude Haiku 5.5).
Uses existing `requests` and `pydantic` dependencies with forced tool-use JSON schemas,
structural transient error classification, circuit breaking, and key redaction.
"""
from __future__ import annotations

import logging
import os
import random
import time
import typing
from typing import Any, Optional, Tuple, TypeVar

import requests
from pydantic import TypeAdapter, ValidationError

try:
    import httpx
except ImportError:
    httpx = None

logger = logging.getLogger(__name__)

_UNSET = object()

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

R = TypeVar("R")


def get_llm_provider(explicit_provider: Optional[str] = None) -> str:
    """
    Resolves the configured LLM provider ('gemini' by default, or 'anthropic' when opted in).
    Blank, whitespace, or unknown values safely resolve to 'gemini'.
    """
    candidate = (explicit_provider or "").strip() or (os.getenv("LLM_PROVIDER") or "").strip()
    if not candidate:
        return "gemini"
    normalized = candidate.lower()
    if normalized == "anthropic":
        return "anthropic"
    if normalized == "gemini":
        return "gemini"
    logger.warning(f"[LLM] Unknown LLM_PROVIDER '{normalized}'; defaulting to 'gemini'.")
    return "gemini"


def get_anthropic_model(task: str = "default", explicit_model: Optional[str] = None) -> str:
    """Resolves Anthropic model name, honoring task-specific ideation overrides."""
    explicit = (explicit_model or "").strip()
    if explicit:
        return explicit
    if task == "ideation":
        ideation_model = (os.getenv("ANTHROPIC_IDEATION_MODEL") or "").strip()
        if ideation_model:
            return ideation_model
    env_model = (os.getenv("ANTHROPIC_MODEL") or "").strip()
    if env_model:
        return env_model
    return DEFAULT_ANTHROPIC_MODEL


def get_anthropic_fallback_model() -> Optional[str]:
    """Returns optional Anthropic fallback model or None when unset/blank."""
    return (os.getenv("ANTHROPIC_FALLBACK_MODEL") or "").strip() or None


def _redact_secret(text: str, secret: str) -> str:
    """Removes secret API key material before strings reach logs or exceptions."""
    if secret and secret in text:
        return text.replace(secret, "[REDACTED]")
    return text


class AnthropicAPIError(Exception):
    """Represents a non-2xx HTTP response returned by the Anthropic Messages API."""

    def __init__(self, status_code: int, message: str, error_type: Optional[str] = None):
        self.status_code = status_code
        self.message = message
        self.error_type = error_type
        super().__init__(message)


def _extract_status_code(err: Any) -> Optional[int]:
    """Extracts a structural HTTP status code attribute without scanning error strings."""
    code = getattr(err, "status_code", None)
    if code is None:
        code = getattr(err, "code", None)
    if code is None:
        code = getattr(getattr(err, "response", None), "status_code", None)
    if code is None or isinstance(code, bool):
        return None
    try:
        return int(code)
    except (ValueError, TypeError):
        return None


def is_anthropic_transient_error(err: Any) -> bool:
    """
    Classifies transient Anthropic errors via HTTP status codes (429, 500, 502, 503, 504, 529)
    or timeout exception types only. Never inspects error text for numeric tokens.
    """
    if isinstance(err, ValidationError) or "validationerror" in type(err).__name__.lower():
        return False

    code_int = _extract_status_code(err)
    if code_int is not None:
        return code_int in ANTHROPIC_TRANSIENT_STATUS_CODES

    if isinstance(err, (TimeoutError, requests.exceptions.Timeout)):
        return True
    if httpx is not None and isinstance(err, httpx.TimeoutException):
        return True
    return False


def _prepare_tool_schema(schema: type[R]) -> Tuple[TypeAdapter[R], bool, dict[str, Any]]:
    """
    Converts a Pydantic model or `list[Model]` into an Anthropic tool object schema.
    Returns (TypeAdapter, is_list_schema, input_schema_dict).
    """
    adapter = TypeAdapter(schema)
    if typing.get_origin(schema) is list:
        input_schema: dict[str, Any] = {
            "type": "object",
            "properties": {"items": adapter.json_schema()},
            "required": ["items"],
        }
        return adapter, True, input_schema

    if hasattr(schema, "model_json_schema"):
        input_schema = schema.model_json_schema()
    else:
        input_schema = adapter.json_schema()
    return adapter, False, input_schema


def _extract_error_details(resp: Any, secret: str) -> Tuple[str, Optional[str]]:
    """Safely extracts and redacts error message and type from a non-2xx HTTP response."""
    err_type: Optional[str] = None
    message = ""
    try:
        body = resp.json()
        if isinstance(body, dict):
            err_obj = body.get("error")
            if isinstance(err_obj, dict):
                err_type = err_obj.get("type")
                message = str(err_obj.get("message") or "")
            elif "message" in body:
                message = str(body.get("message") or "")
    except Exception:
        message = str(getattr(resp, "text", "") or "")
    if not message:
        message = f"HTTP {getattr(resp, 'status_code', 'unknown')}"
    return _redact_secret(message, secret), err_type


class AnthropicClient:
    """Zero-dependency Messages API client using forced tool_use for Pydantic validation."""

    def __init__(
        self,
        api_key: Any = _UNSET,
        model: Optional[str] = None,
        fallback_model: Optional[str] = None,
        rate_limit_delay: float = DEFAULT_RATE_LIMIT_DELAY,
        timeout_s: float = DEFAULT_ANTHROPIC_TIMEOUT_S,
        session: Any = None,
    ):
        if api_key is _UNSET:
            self.api_key = (os.getenv("ANTHROPIC_API_KEY") or "").strip()
        else:
            self.api_key = (api_key or "").strip()

        self.model = (model or "").strip() or get_anthropic_model()
        self.fallback_model = (fallback_model or "").strip() or get_anthropic_fallback_model()
        self.rate_limit_delay = rate_limit_delay
        self.timeout_s = timeout_s
        self.session = session if session is not None else requests.Session()
        self._last_call_time: float = 0.0
        self._consecutive_failures: int = 0

    def _throttle(self) -> None:
        if self._last_call_time > 0 and self.rate_limit_delay > 0:
            elapsed = time.monotonic() - self._last_call_time
            remaining = self.rate_limit_delay - elapsed
            if remaining > 0:
                time.sleep(remaining)

    def _record_call(self) -> None:
        self._last_call_time = time.monotonic()

    def generate_structured(
        self,
        *,
        user_prompt: str,
        system_instruction: str,
        schema: type[R],
        tool_name: str,
        temperature: float = 0.1,
        max_tokens: int = DEFAULT_ANTHROPIC_MAX_TOKENS,
    ) -> Optional[R]:
        """Executes a forced tool_use Messages request and returns a Pydantic-validated object."""
        if not self.api_key:
            return None

        if self._consecutive_failures >= CIRCUIT_BREAK_AFTER:
            from src.extractor.gemini_client import DailyQuotaExhaustedError

            raise DailyQuotaExhaustedError(
                f"Anthropic circuit open after {self._consecutive_failures} consecutive failed calls"
            )

        adapter, is_list_schema, input_schema = _prepare_tool_schema(schema)
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": ANTHROPIC_VERSION,
            "content-type": "application/json",
        }

        active_model = self.model
        backoff = INITIAL_BACKOFF
        start_time = time.monotonic()

        for attempt in range(1, MAX_RETRIES + 1):
            self._throttle()
            self._record_call()
            payload = {
                "model": active_model,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "system": system_instruction,
                "messages": [{"role": "user", "content": user_prompt}],
                "tools": [
                    {
                        "name": tool_name,
                        "description": f"Return structured JSON output for {tool_name}.",
                        "input_schema": input_schema,
                    }
                ],
                "tool_choice": {"type": "tool", "name": tool_name},
            }

            try:
                resp = self.session.post(
                    ANTHROPIC_MESSAGES_URL,
                    headers=headers,
                    json=payload,
                    timeout=self.timeout_s,
                )
                status_code = int(getattr(resp, "status_code", 0))
                if not (200 <= status_code < 300):
                    msg, err_type = _extract_error_details(resp, self.api_key)
                    raise AnthropicAPIError(status_code=status_code, message=msg, error_type=err_type)

                body = resp.json()
                blocks = body.get("content", []) if isinstance(body, dict) else []
                tool_input: Any = None
                found_tool = False
                for block in blocks:
                    if (
                        isinstance(block, dict)
                        and block.get("type") == "tool_use"
                        and block.get("name") == tool_name
                    ):
                        tool_input = block.get("input")
                        found_tool = True
                        break

                if not found_tool:
                    logger.error(
                        f"[AnthropicClient] Attempt {attempt}: missing tool_use block for {tool_name}."
                    )
                    break

                raw_value = tool_input.get("items") if (is_list_schema and isinstance(tool_input, dict)) else tool_input
                parsed = adapter.validate_python(raw_value)
                self._consecutive_failures = 0
                return parsed

            except ValidationError as ve:
                safe_ve = _redact_secret(str(ve), self.api_key)
                logger.error(f"[AnthropicClient] Schema validation error (non-transient): {safe_ve[:240]}")
                break
            except Exception as err:
                safe_err = _redact_secret(str(err), self.api_key)
                if not is_anthropic_transient_error(err):
                    logger.error(f"[AnthropicClient] Non-transient error: {safe_err[:200]}")
                    break

                code_int = _extract_status_code(err)
                if (
                    code_int in (503, 504, 529)
                    and self.fallback_model
                    and active_model != self.fallback_model
                ):
                    active_model = self.fallback_model

                if attempt < MAX_RETRIES:
                    jitter = random.uniform(0.2, 1.0)
                    sleep_s = backoff + jitter
                    backoff *= 2.0
                    elapsed = time.monotonic() - start_time
                    if elapsed + sleep_s >= DEFAULT_OVERALL_DEADLINE:
                        logger.warning(
                            f"[AnthropicClient] Overall deadline reached ({elapsed:.1f}s + {sleep_s:.1f}s >= {DEFAULT_OVERALL_DEADLINE}s); aborting retries."
                        )
                        break
                    logger.warning(
                        f"[AnthropicClient] Transient error ({safe_err[:120]}); retry {attempt}/{MAX_RETRIES} in {sleep_s:.1f}s on {active_model}."
                    )
                    time.sleep(sleep_s)

        self._consecutive_failures += 1
        return None
