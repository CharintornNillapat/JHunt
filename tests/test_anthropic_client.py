# tests/test_anthropic_client.py
"""
Hermetic unit tests for opt-in Anthropic (Claude Haiku 5.5) provider support.
Zero network calls: mocks requests.Session.post, patches time.sleep, and blanks
all production credentials and provider env vars.
"""
import logging
import os
import unittest
from unittest.mock import MagicMock, patch

import requests

from gemini_filter import JobVerdict, filter_semantically
from src.extractor.anthropic_client import (
    ANTHROPIC_MESSAGES_URL,
    ANTHROPIC_VERSION,
    DEFAULT_ANTHROPIC_MODEL,
    AnthropicAPIError,
    AnthropicClient,
    get_anthropic_model,
    get_llm_provider,
    is_anthropic_transient_error,
)
from src.extractor.llm_extractor import GeminiExtractor
from src.extractor.schemas import BatchExtractedJob, FailureMode, ProjectIdeaSpec
from src.generator.ideation_engine import IdeationEngine

_BLANK_ENV = {
    "TURSO_DATABASE_URL": "",
    "TURSO_AUTH_TOKEN": "",
    "TURSO_API_TOKEN": "",
    "GEMINI_API_KEY": "",
    "GEMINI_MODEL": "",
    "GEMINI_ENABLED": "",
    "TELEGRAM_BOT_TOKEN": "",
    "TELEGRAM_CHAT_ID": "",
    "LLM_PROVIDER": "",
    "ANTHROPIC_API_KEY": "",
    "ANTHROPIC_MODEL": "",
    "ANTHROPIC_IDEATION_MODEL": "",
    "ANTHROPIC_FALLBACK_MODEL": "",
}


def _sample_spec_dict(title: str = "Idempotent PromptPay Webhook Ledger") -> dict:
    return {
        "title": title,
        "core_problem": "Handle duplicate PromptPay webhook deliveries without double-crediting.",
        "domain_industry": "Fintech / Payments Thailand",
        "target_tech_stack": ["Python", "FastAPI", "PostgreSQL"],
        "system_boundary": "One FastAPI service and one PostgreSQL database running locally.",
        "walking_skeleton": [
            "Accept POST webhook request and persist raw payload",
            "Deduplicate by transaction reference inside DB transaction",
        ],
        "contracts": "POST /webhooks/promptpay returns 200 OK or 409 Conflict; never 422 on retries.",
        "database_schema": "CREATE TABLE ledger (id BIGSERIAL PRIMARY KEY, ref TEXT UNIQUE NOT NULL);",
        "failure_modes": [
            {
                "failure": "Duplicate webhook retry arrives concurrently",
                "recovery": "Commit FAILED audit status in an autonomous transaction outside main rollback.",
            }
        ],
        "acceptance_tests": [
            "pytest with asyncio.gather: 20 duplicate webhooks produce 1 ledger row under any interleaving"
        ],
        "out_of_scope": ["Multi-region deployment", "Admin dashboard"],
        "difficulty": "Junior",
    }


def _tool_use_response(status_code: int, tool_name: str, tool_input: dict) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = {
        "id": "msg_test_01",
        "type": "message",
        "role": "assistant",
        "content": [
            {
                "type": "tool_use",
                "id": "toolu_test_01",
                "name": tool_name,
                "input": tool_input,
            }
        ],
    }
    resp.text = ""
    return resp


def _error_response(status_code: int, message: str, error_type: str = "api_error") -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = {"type": "error", "error": {"type": error_type, "message": message}}
    resp.text = message
    return resp


@patch.dict("os.environ", _BLANK_ENV)
class TestAnthropicConfigAndClient(unittest.TestCase):
    def test_get_llm_provider_defaults_to_gemini_on_unset_blank_or_unknown(self):
        self.assertEqual(get_llm_provider(), "gemini")
        self.assertEqual(get_llm_provider(""), "gemini")
        self.assertEqual(get_llm_provider("   "), "gemini")
        self.assertEqual(get_llm_provider("gemini"), "gemini")
        with self.assertLogs("src.extractor.anthropic_client", level="WARNING"):
            self.assertEqual(get_llm_provider("unknown_provider"), "gemini")

        self.assertEqual(get_llm_provider("ANTHROPIC"), "anthropic")
        self.assertEqual(get_llm_provider("  anthropic  "), "anthropic")

        with patch.dict("os.environ", {"LLM_PROVIDER": "   "}):
            self.assertEqual(get_llm_provider(), "gemini")
        with patch.dict("os.environ", {"LLM_PROVIDER": "anthropic"}):
            self.assertEqual(get_llm_provider(), "anthropic")

    def test_get_anthropic_model_supports_ideation_override(self):
        self.assertEqual(get_anthropic_model(), DEFAULT_ANTHROPIC_MODEL)
        self.assertEqual(DEFAULT_ANTHROPIC_MODEL, "claude-haiku-5-5")

        with patch.dict("os.environ", {"ANTHROPIC_MODEL": "claude-haiku-custom"}):
            self.assertEqual(get_anthropic_model(), "claude-haiku-custom")
            self.assertEqual(get_anthropic_model(task="ideation"), "claude-haiku-custom")

        with patch.dict(
            "os.environ",
            {
                "ANTHROPIC_MODEL": "claude-haiku-custom",
                "ANTHROPIC_IDEATION_MODEL": "claude-sonnet-5-5",
            },
        ):
            self.assertEqual(get_anthropic_model(task="default"), "claude-haiku-custom")
            self.assertEqual(get_anthropic_model(task="ideation"), "claude-sonnet-5-5")

    def test_anthropic_client_parses_single_model_tool_use_response(self):
        mock_session = MagicMock()
        mock_session.post.return_value = _tool_use_response(
            200, "emit_ideationengine", _sample_spec_dict()
        )
        client = AnthropicClient(
            api_key="sk-ant-test-key",
            model="claude-haiku-5-5",
            rate_limit_delay=0.0,
            session=mock_session,
        )

        result = client.generate_structured(
            user_prompt="Design a project",
            system_instruction="Be concise",
            schema=ProjectIdeaSpec,
            tool_name="emit_ideationengine",
            temperature=0.7,
        )

        self.assertIsInstance(result, ProjectIdeaSpec)
        self.assertEqual(result.title, "Idempotent PromptPay Webhook Ledger")

        call_kwargs = mock_session.post.call_args.kwargs
        self.assertEqual(mock_session.post.call_args.args[0], ANTHROPIC_MESSAGES_URL)
        self.assertEqual(call_kwargs["headers"]["x-api-key"], "sk-ant-test-key")
        self.assertEqual(call_kwargs["headers"]["anthropic-version"], ANTHROPIC_VERSION)
        self.assertEqual(
            call_kwargs["json"]["tool_choice"],
            {"type": "tool", "name": "emit_ideationengine"},
        )
        self.assertEqual(
            call_kwargs["json"]["tools"][0]["input_schema"]["type"],
            "object",
        )

    def test_anthropic_client_parses_list_model_wrapped_tool_use_response(self):
        mock_session = MagicMock()
        batch_item = {
            "id": 0,
            "job_title": "Junior Python Developer",
            "company": "Bangkok Tech",
            "experience_level": "Junior",
            "must_have_skills": ["Python", "SQL"],
            "nice_to_have_skills": [],
            "frameworks": ["FastAPI"],
            "databases": ["PostgreSQL"],
            "cloud_infra": ["Docker"],
            "tools": ["Git"],
        }
        mock_session.post.return_value = _tool_use_response(
            200, "emit_geminiextractor", {"items": [batch_item]}
        )
        client = AnthropicClient(
            api_key="sk-ant-test-key",
            rate_limit_delay=0.0,
            session=mock_session,
        )

        result = client.generate_structured(
            user_prompt="Extract jobs",
            system_instruction="Extract accurately",
            schema=list[BatchExtractedJob],
            tool_name="emit_geminiextractor",
        )

        self.assertIsInstance(result, list)
        self.assertEqual(len(result), 1)
        self.assertIsInstance(result[0], BatchExtractedJob)
        self.assertEqual(result[0].job_title, "Junior Python Developer")

        input_schema = mock_session.post.call_args.kwargs["json"]["tools"][0]["input_schema"]
        self.assertEqual(input_schema["type"], "object")
        self.assertIn("items", input_schema["properties"])
        self.assertEqual(input_schema["required"], ["items"])

    def test_anthropic_client_retries_on_transient_status_codes_429_529_500_and_timeout(self):
        mock_session = MagicMock()
        mock_session.post.side_effect = [
            _error_response(429, "rate limited"),
            _error_response(529, "overloaded"),
            requests.exceptions.Timeout("timed out"),
            _tool_use_response(200, "emit_ideationengine", _sample_spec_dict("Recovered Spec")),
        ]
        client = AnthropicClient(
            api_key="sk-ant-test-key",
            model="claude-haiku-5-5",
            fallback_model="claude-haiku-fallback",
            rate_limit_delay=0.0,
            session=mock_session,
        )

        with patch("src.extractor.anthropic_client.time.sleep") as mock_sleep:
            result = client.generate_structured(
                user_prompt="Design",
                system_instruction="Sys",
                schema=ProjectIdeaSpec,
                tool_name="emit_ideationengine",
            )

        self.assertIsNotNone(result)
        self.assertEqual(result.title, "Recovered Spec")
        self.assertEqual(mock_session.post.call_count, 4)
        self.assertEqual(mock_sleep.call_count, 3)
        # Third attempt after 529 must have switched to fallback_model
        third_call_model = mock_session.post.call_args_list[2].kwargs["json"]["model"]
        self.assertEqual(third_call_model, "claude-haiku-fallback")

        # Also verify HTTP 500 is transient
        self.assertTrue(is_anthropic_transient_error(AnthropicAPIError(500, "internal server error")))

    def test_anthropic_client_does_not_retry_on_400_401_or_digit_in_error_text(self):
        self.assertFalse(is_anthropic_transient_error(ValueError("Salary 529 THB invalid")))
        self.assertFalse(is_anthropic_transient_error(AnthropicAPIError(400, "bad request")))
        self.assertFalse(is_anthropic_transient_error(AnthropicAPIError(401, "unauthorized")))

        mock_session = MagicMock()
        mock_session.post.return_value = _error_response(401, "invalid api key")
        client = AnthropicClient(
            api_key="sk-ant-test-key",
            rate_limit_delay=0.0,
            session=mock_session,
        )

        with patch("src.extractor.anthropic_client.time.sleep") as mock_sleep:
            result = client.generate_structured(
                user_prompt="Design",
                system_instruction="Sys",
                schema=ProjectIdeaSpec,
                tool_name="emit_ideationengine",
            )

        self.assertIsNone(result)
        self.assertEqual(mock_session.post.call_count, 1)
        mock_sleep.assert_not_called()

    def test_anthropic_client_aborts_without_retry_on_pydantic_validation_error(self):
        mock_session = MagicMock()
        mock_session.post.return_value = _tool_use_response(
            200,
            "emit_ideationengine",
            {"title": "Missing Required Fields Only"},
        )
        client = AnthropicClient(
            api_key="sk-ant-test-key",
            rate_limit_delay=0.0,
            session=mock_session,
        )

        with patch("src.extractor.anthropic_client.time.sleep") as mock_sleep:
            result = client.generate_structured(
                user_prompt="Design",
                system_instruction="Sys",
                schema=ProjectIdeaSpec,
                tool_name="emit_ideationengine",
            )

        self.assertIsNone(result)
        self.assertEqual(mock_session.post.call_count, 1)
        mock_sleep.assert_not_called()

    def test_anthropic_client_fails_open_when_api_key_missing_or_blank(self):
        for blank_key in ("", "   ", None):
            with self.subTest(blank_key=blank_key):
                mock_session = MagicMock()
                client = AnthropicClient(
                    api_key=blank_key,
                    rate_limit_delay=0.0,
                    session=mock_session,
                )
                result = client.generate_structured(
                    user_prompt="Design",
                    system_instruction="Sys",
                    schema=ProjectIdeaSpec,
                    tool_name="emit_ideationengine",
                )
                self.assertIsNone(result)
                mock_session.post.assert_not_called()

    def test_anthropic_client_redacts_api_key_from_error_logs(self):
        secret = "sk-ant-test-secret-xyz123"
        mock_session = MagicMock()
        mock_session.post.return_value = _error_response(
            403, f"Forbidden for key {secret}"
        )
        client = AnthropicClient(
            api_key=secret,
            rate_limit_delay=0.0,
            session=mock_session,
        )

        with self.assertLogs("src.extractor.anthropic_client", level=logging.WARNING) as cm:
            result = client.generate_structured(
                user_prompt="Design",
                system_instruction="Sys",
                schema=ProjectIdeaSpec,
                tool_name="emit_ideationengine",
            )

        self.assertIsNone(result)
        combined = "\n".join(cm.output)
        self.assertNotIn(secret, combined)

    def test_gemini_extractor_routes_to_anthropic_when_provider_is_anthropic(self):
        mock_anth = MagicMock(spec=AnthropicClient)
        mock_anth.generate_structured.return_value = [
            BatchExtractedJob(
                id=0,
                job_title="Junior Go Developer",
                company="Siam Cloud",
                experience_level="Junior",
                must_have_skills=["Go", "PostgreSQL"],
            )
        ]

        extractor = GeminiExtractor(
            provider="anthropic",
            anthropic_client=mock_anth,
            anthropic_model="claude-haiku-5-5",
            rate_limit_delay=0.0,
        )
        out = extractor.extract_batch(
            [{"id": "j1", "title": "Junior Go Developer", "company": "Siam Cloud", "teaser": "Go SQL"}]
        )

        self.assertIn("j1", out)
        self.assertEqual(out["j1"].must_have_skills, ["Go", "PostgreSQL"])
        mock_anth.generate_structured.assert_called_once()

    def test_ideation_engine_routes_to_anthropic_with_ideation_model_override_and_fallback(self):
        spec = ProjectIdeaSpec(**_sample_spec_dict("Clinic Appointment Reminder Queue"))
        mock_anth = MagicMock(spec=AnthropicClient)
        mock_anth.generate_structured.return_value = spec

        with patch.dict(
            "os.environ",
            {
                "LLM_PROVIDER": "anthropic",
                "ANTHROPIC_API_KEY": "sk-ant-test-key",
                "ANTHROPIC_IDEATION_MODEL": "claude-sonnet-5-5",
            },
        ):
            engine = IdeationEngine(anthropic_client=mock_anth, rate_limit_delay=0.0)
            self.assertEqual(engine.provider, "anthropic")
            self.assertEqual(engine.model, "claude-sonnet-5-5")
            out = engine.generate_project_spec("Backend Engineer", ["Python", "FastAPI"])
            self.assertEqual(out.title, "Clinic Appointment Reminder Queue")
            mock_anth.generate_structured.assert_called_once()

        # Blank ANTHROPIC_API_KEY fails open to deterministic curated archetype
        with patch.dict(
            "os.environ",
            {
                "LLM_PROVIDER": "anthropic",
                "ANTHROPIC_API_KEY": "   ",
            },
        ):
            offline_engine = IdeationEngine(rate_limit_delay=0.0)
            fallback_spec = offline_engine.generate_project_spec("Backend Engineer", ["Python"])
            self.assertTrue(IdeationEngine.is_fallback(fallback_spec))

    def test_filter_semantically_supports_anthropic_provider_and_fails_open(self):
        jobs = [
            {"id": "j1", "title": "Junior Python Developer", "company": "Co 1", "teaser": "Python"},
            {"id": "j2", "title": "Sales Executive", "company": "Co 2", "teaser": "B2B sales"},
        ]
        verdicts = [
            JobVerdict(index=0, keep=True, score=9, reason="Entry python engineering"),
            JobVerdict(index=1, keep=False, score=1, reason="Non-engineering sales role"),
        ]

        with patch("gemini_filter.AnthropicClient") as mock_cls:
            mock_instance = MagicMock()
            mock_instance.generate_structured.return_value = verdicts
            mock_cls.return_value = mock_instance

            kept = filter_semantically(
                jobs,
                {
                    "gemini_enabled": True,
                    "llm_provider": "anthropic",
                    "anthropic_api_key": "sk-ant-test-key",
                    "anthropic_model": "claude-haiku-5-5",
                },
            )

        self.assertEqual([j["id"] for j in kept], ["j1"])
        mock_instance.generate_structured.assert_called_once()

        # Blank key fails open (all jobs kept)
        kept_blank = filter_semantically(
            jobs,
            {
                "gemini_enabled": True,
                "llm_provider": "anthropic",
                "anthropic_api_key": "",
            },
        )
        self.assertEqual([j["id"] for j in kept_blank], ["j1", "j2"])

        # API error fails open (all jobs kept)
        with patch("gemini_filter.AnthropicClient") as mock_cls_err:
            mock_err = MagicMock()
            mock_err.generate_structured.side_effect = RuntimeError("unexpected failure")
            mock_cls_err.return_value = mock_err

            kept_err = filter_semantically(
                jobs,
                {
                    "gemini_enabled": True,
                    "llm_provider": "anthropic",
                    "anthropic_api_key": "sk-ant-test-key",
                },
            )
        self.assertEqual([j["id"] for j in kept_err], ["j1", "j2"])


if __name__ == "__main__":
    unittest.main()
