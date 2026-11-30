# src/generator/ideation_engine.py
"""
Ideation Engine for portfolio project specifications.
Turns a role's dominant market stack into one tightly scoped, locally verifiable
project spec: one core problem, one service, one datastore.
"""
from __future__ import annotations

import logging
import re
from typing import Any, List, Optional

from google.genai import types

from src.extractor.anthropic_client import get_anthropic_model, get_llm_provider
from src.extractor.gemini_client import _UNSET, BaseGeminiService, DailyQuotaExhaustedError
from src.extractor.schemas import FailureMode, ProjectIdeaSpec
from src.storage.schema import canonicalize_skill_name

logger = logging.getLogger(__name__)

BASELINE_NOISE_TOOLS = frozenset({
    "git", "github", "gitlab", "vs code", "vscode", "bash", "postman", "jira"
})


def clean_target_tech_stack(stack: List[str]) -> List[str]:
    """Canonicalizes tech stack names, removes baseline noise tools, and dedupes preserving order."""
    cleaned: List[str] = []
    seen: set[str] = set()
    for raw in stack or []:
        canon = canonicalize_skill_name(str(raw))
        lower = canon.lower()
        if not canon or lower in BASELINE_NOISE_TOOLS or lower in seen:
            continue
        seen.add(lower)
        cleaned.append(canon)
    return cleaned


IDEATION_SYSTEM_INSTRUCTION = """You design portfolio projects for entry-level and junior software engineers (0-2 years experience) applying to companies in Thailand.
Each project must be buildable and verifiable solo on a laptop in 1 to 2 weeks, with difficulty set to 'Beginner' or 'Junior' (never 'Senior' or 'Advanced').

Depth over breadth:
- Choose ONE core engineering problem and solve it thoroughly. Good examples: crediting a merchant ledger exactly once when PromptPay payment webhooks are retried concurrently; ingesting out-of-order delivery telemetry with a dead-letter table for malformed messages. Every section of the spec must serve that one problem.
- System boundary: exactly one service and one primary datastore, plus at most one cache or queue, and only when the core problem cannot be solved without it. No microservices, no second database, no service mesh, no multi-region setup.
- Ground the problem in a real Thailand business context without widening the scope.
- Use the provided market stack where it fits the core problem. Leave out anything the problem does not need.
- target_tech_stack: list bare technology names without version numbers (e.g. 'Python', 'PostgreSQL', 'FastAPI', not 'Python 3.12' or 'PostgreSQL 16').

Every section must be concrete enough to build from:
- walking_skeleton: ordered steps. Step 1 is a thin end-to-end slice that runs locally (request in, row stored, result readable). Each later step adds one capability.
- contracts: typed request, response and event models (Pydantic or OpenAPI) with status codes. Webhook retry responses must use HTTP 5xx (e.g. 503 Service Unavailable) or 409 Conflict, and NEVER 422 Unprocessable Entity (senders treat 4xx as terminal client errors and drop the event).
- database_schema: tables, keys and the constraints that enforce the core invariant. On failures, status updates (e.g. recording a FAILED state or dead-letter row) must be committed in an autonomous or independent transaction before or outside the main rollback so the failure state is preserved.
- failure_modes: concrete failures (duplicate delivery, crash between two writes, dependency down, malformed input) and how the system detects and recovers from each.
- acceptance_tests: 3 to 5 falsifiable checks runnable locally with pytest, Locust or Playwright, stated as counts or invariants (for example "100 duplicate deliveries produce exactly 1 ledger row"). Verification checks must hold true under any request interleaving (no flaky assumptions about scheduling order). For in-test concurrency, specify asyncio.gather with httpx.AsyncClient or a thread pool; never rely on pytest-xdist for in-test concurrency assertions.
- out_of_scope: 3 to 5 tempting additions deliberately excluded to keep the project buildable by one developer on a laptop in two to four weeks.

Forbidden:
- Latency percentiles, throughput figures, user counts or uptime numbers as targets or facts.
- Storing or processing card numbers, CVVs or bank credentials. Use tokenized references or PromptPay transaction ids.
- Lists of patterns or tools the core problem does not need.
- Toy CRUD apps (to-do lists, blogs, note takers).
- Repeating any existing blueprint title or business domain listed in the prompt. Diversify across Thailand industries such as e-commerce, clinic booking, edtech, BTS/MRT transit, SME inventory, restaurant POS, condo management, HR leave tracking, agrotech, and logistics.
"""

_BACKEND_FALLBACK = ProjectIdeaSpec(
    title="Idempotent PromptPay Webhook Processor",
    domain_industry="FinTech / PromptPay payments (Thailand)",
    core_problem=(
        "A payment provider retries PromptPay confirmation webhooks, sometimes concurrently. "
        "Each confirmed payment must credit the merchant ledger exactly once."
    ),
    target_tech_stack=["Python", "FastAPI", "PostgreSQL", "Docker"],
    system_boundary=(
        "One FastAPI service and one PostgreSQL database. In scope: webhook intake, signature check, "
        "idempotent ledger write, merchant balance read. Out of scope: QR generation, refunds, settlement files, any UI."
    ),
    walking_skeleton=[
        "POST /webhooks/promptpay stores the raw event; GET /merchants/{id}/balance reads it back; runs with docker compose up",
        "Verify the HMAC signature and reject unsigned or tampered payloads before touching the database",
        "Write the ledger entry in the same transaction as the event row, with a UNIQUE constraint on event_id",
        "Make concurrent duplicate deliveries of one event produce a single ledger entry",
        "Add a startup sweep that re-processes stored events whose ledger write never happened",
    ],
    contracts=(
        "Pydantic `PromptPayWebhook(event_id: str, transaction_ref: str, amount_satang: int, merchant_id: str, paid_at: datetime)`. "
        "`POST /webhooks/promptpay` returns 200 `{status: 'accepted' | 'duplicate'}`, 401 on a bad signature, 422 on a schema error, "
        "503 when the database is unavailable. `GET /merchants/{merchant_id}/balance` returns `{merchant_id, balance_satang}`."
    ),
    database_schema=(
        "`webhook_events(event_id TEXT PRIMARY KEY, payload JSONB, received_at, processed_at NULL)`; "
        "`ledger_entries(id BIGSERIAL, event_id TEXT UNIQUE REFERENCES webhook_events, merchant_id TEXT, "
        "amount_satang BIGINT CHECK (amount_satang > 0), created_at)`. Balance is SUM(amount_satang) per merchant."
    ),
    failure_modes=[
        FailureMode(
            failure="The provider delivers the same event twice, possibly at the same moment",
            recovery="INSERT ... ON CONFLICT (event_id) DO NOTHING inside one transaction; the loser returns 'duplicate' and writes nothing",
        ),
        FailureMode(
            failure="The service crashes after storing the event but before writing the ledger entry",
            recovery="The event keeps processed_at NULL; the startup sweep re-processes it and the unique event_id makes the retry safe",
        ),
        FailureMode(
            failure="PostgreSQL is unavailable",
            recovery="Return 503 so the provider retries later; never acknowledge an event that was not persisted",
        ),
        FailureMode(
            failure="A tampered or replayed payload",
            recovery="Reject on HMAC mismatch or a timestamp outside the allowed window, before any database write",
        ),
    ],
    acceptance_tests=[
        "pytest: posting the same event 100 times yields exactly 1 ledger row",
        "pytest: 20 concurrent requests for one event_id (asyncio.gather against a test Postgres) yield exactly 1 ledger row",
        "pytest: killing the process between the event insert and the ledger write, then restarting, yields exactly 1 ledger row",
        "pytest: a payload with a wrong signature returns 401 and leaves both tables unchanged",
        "Locust: a mixed run of unique and duplicate events ends with ledger row count equal to the number of unique events",
    ],
    out_of_scope=[
        "Card payments or storing any card or bank credentials",
        "Refunds and chargebacks",
        "Settlement file reconciliation",
        "Multi-service deployment",
    ],
    difficulty="Intermediate",
)

_DATA_FALLBACK = ProjectIdeaSpec(
    title="Delivery Telemetry Ingestion with a Dead-Letter Table",
    domain_industry="Food delivery logistics (Thailand)",
    core_problem=(
        "Rider GPS pings arrive in batches, out of order, sometimes duplicated and sometimes malformed. "
        "Every valid ping must be stored exactly once without one bad ping rejecting its whole batch."
    ),
    target_tech_stack=["Python", "FastAPI", "PostgreSQL", "Docker"],
    system_boundary=(
        "One FastAPI ingestion service and one PostgreSQL database; the dead-letter queue is a table, not a broker. "
        "Out of scope: live maps, Kafka, Spark, ETA prediction."
    ),
    walking_skeleton=[
        "POST /pings stores a batch; GET /trips/{trip_id}/track returns the stored points; runs with docker compose up",
        "Validate each ping individually; valid ones go to pings, invalid ones go to dead_letters with a reason",
        "Deduplicate device retries with a primary key on (device_id, seq)",
        "Return tracks ordered by recorded_at rather than arrival order",
        "Add POST /dead-letters/replay to re-run stored failures after a parser fix",
    ],
    contracts=(
        "Pydantic `Ping(device_id: str, trip_id: str, seq: int, lat: float (-90..90), lon: float (-180..180), recorded_at: datetime)`. "
        "`POST /pings` takes a JSON array and returns 200 `{accepted: int, duplicates: int, dead_lettered: int}`, 503 when the database is down. "
        "`GET /trips/{trip_id}/track` returns points ordered by recorded_at. `POST /dead-letters/replay` returns `{replayed: int, still_failing: int}`."
    ),
    database_schema=(
        "`pings(device_id TEXT, seq INT, trip_id TEXT, lat DOUBLE PRECISION, lon DOUBLE PRECISION, recorded_at TIMESTAMPTZ, "
        "received_at TIMESTAMPTZ, PRIMARY KEY (device_id, seq))` with an index on (trip_id, recorded_at); "
        "`dead_letters(id BIGSERIAL, raw JSONB, reason TEXT, received_at, replayed_at NULL)`."
    ),
    failure_modes=[
        FailureMode(
            failure="One malformed ping inside a valid batch",
            recovery="Validate per item; the bad ping goes to dead_letters with its error and the rest of the batch is stored",
        ),
        FailureMode(
            failure="A device resends a batch after a timeout",
            recovery="ON CONFLICT (device_id, seq) DO NOTHING; the response counts duplicates instead of failing",
        ),
        FailureMode(
            failure="The database fails halfway through a batch",
            recovery="The batch is one transaction, so it rolls back fully; the client gets 503 and the retry is deduplicated",
        ),
        FailureMode(
            failure="Pings arrive out of order",
            recovery="Order by recorded_at at read time; never infer order from arrival",
        ),
    ],
    acceptance_tests=[
        "pytest: a batch of 50 pings with 1 malformed stores 49 rows and 1 dead letter",
        "pytest: sending the same batch twice leaves 49 rows",
        "pytest: a shuffled batch returns a track sorted by recorded_at",
        "pytest: replay after fixing the parser moves the dead letter into pings and sets replayed_at",
        "Locust: after a mixed run, the pings row count equals the number of unique valid pings sent",
    ],
    out_of_scope=["Live map UI", "Kafka or any external broker", "ETA prediction", "Multi-region storage"],
    difficulty="Intermediate",
)

_FRONTEND_FALLBACK = ProjectIdeaSpec(
    title="Offline-Tolerant Delivery Dispatch Board",
    domain_industry="On-demand delivery operations (Thailand)",
    core_problem=(
        "Dispatchers assign riders to orders while their connection drops in and out. "
        "Each assignment must apply exactly once, and conflicting assignments must surface instead of silently overwriting."
    ),
    target_tech_stack=["TypeScript", "React", "Next.js", "PostgreSQL"],
    system_boundary=(
        "One Next.js app (UI plus route handlers) and one PostgreSQL database. "
        "Out of scope: maps, real GPS, payments, external auth providers."
    ),
    walking_skeleton=[
        "List orders and riders from PostgreSQL and assign a rider through POST /api/actions",
        "Give every action a client-generated UUID and record applied ids in applied_actions",
        "Queue actions in an IndexedDB outbox while offline and flush them in order when back online",
        "Reject assignments made against a stale order version and show the server state",
    ],
    contracts=(
        "TypeScript `AssignAction { actionId: string; orderId: string; riderId: string; baseVersion: number }`. "
        "`POST /api/actions` returns 200 `{status: 'applied' | 'duplicate' | 'conflict', order}`. "
        "`GET /api/orders?sinceVersion=n` returns orders changed after version n."
    ),
    database_schema=(
        "`orders(id TEXT PRIMARY KEY, status TEXT, rider_id TEXT NULL, version INT NOT NULL)`; "
        "`applied_actions(action_id UUID PRIMARY KEY, order_id TEXT, applied_at TIMESTAMPTZ)`. "
        "An update applies only WHERE version = baseVersion."
    ),
    failure_modes=[
        FailureMode(
            failure="The network drops after the server applied an action but before the client saw the response",
            recovery="The client retries with the same actionId; applied_actions turns the retry into 'duplicate'",
        ),
        FailureMode(
            failure="Two dispatchers assign the same order",
            recovery="The version check lets one apply; the other gets 'conflict' and the UI shows the current assignment",
        ),
        FailureMode(
            failure="The tab closes with actions still queued",
            recovery="The IndexedDB outbox persists and is flushed on the next load",
        ),
    ],
    acceptance_tests=[
        "Playwright: assign while offline, go online, and exactly 1 applied_actions row exists",
        "Vitest: sending the same action twice returns 'applied' then 'duplicate'",
        "Playwright: two contexts assigning one order produce 1 'applied' and 1 'conflict'",
        "Playwright: reloading with queued actions flushes them and the outbox ends empty",
    ],
    out_of_scope=["Maps and live GPS", "Payments", "Push notifications", "Native mobile app"],
    difficulty="Intermediate",
)

_FULLSTACK_FALLBACK = ProjectIdeaSpec(
    title="Condo Parcel Locker Notification Portal",
    domain_industry="Residential property operations (Thailand)",
    core_problem=(
        "Juristic staff log incoming parcels for condo residents while residents check pickup PINs on mobile. "
        "Each parcel pickup must verify its one-time code once and prevent double-release."
    ),
    target_tech_stack=["TypeScript", "React", "Next.js", "PostgreSQL"],
    system_boundary=(
        "One Next.js application (UI and API routes) and one PostgreSQL database. "
        "Out of scope: Line OA webhook billing, CCTV integration, native mobile apps."
    ),
    walking_skeleton=[
        "Create a parcel intake form that stores room number, tracking code, and a one-time PIN",
        "Expose GET /api/parcels?room=... so residents view waiting parcels without exposing other rooms",
        "Implement POST /api/parcels/{id}/pickup with an atomic status check so a PIN works once",
        "Add unit and Playwright checks for double-pickup conflict handling",
    ],
    contracts=(
        "`POST /api/parcels` returns 201 `{id, pickupCode}`; `POST /api/parcels/{id}/pickup` "
        "returns 200 `{status: 'picked_up'}` or 409 `{status: 'already_picked_up'}`."
    ),
    database_schema=(
        "`parcels(id UUID PRIMARY KEY, room_no TEXT NOT NULL, tracking_no TEXT UNIQUE, "
        "pin_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'WAITING', picked_up_at TIMESTAMPTZ NULL)`."
    ),
    failure_modes=[
        FailureMode(
            failure="Two staff members submit the pickup confirmation at the same moment",
            recovery="Run UPDATE parcels SET status='PICKED_UP' WHERE id=? AND status='WAITING'; return 409 when 0 rows update",
        ),
        FailureMode(
            failure="A courier scans the same tracking barcode twice",
            recovery="Enforce UNIQUE(tracking_no) and return the existing parcel record idempotently",
        ),
    ],
    acceptance_tests=[
        "Playwright: logging a parcel shows it on the resident lookup view and clears after pickup",
        "pytest/Vitest: two concurrent pickup requests yield one 200 and one 409 response",
        "Vitest: duplicate tracking number submission creates only 1 database row",
    ],
    out_of_scope=["Line OA push notifications", "OCR label scanning", "Multi-building admin federation"],
    difficulty="Junior",
)

_AI_ML_FALLBACK = ProjectIdeaSpec(
    title="Thai SME Invoice Extraction & Validation Queue",
    domain_industry="SME accounting automation (Thailand)",
    core_problem=(
        "Accounting teams upload Thai and English supplier invoices that contain noisy OCR totals. "
        "Each parsed invoice must pass arithmetic sum checks before entering the approved ledger."
    ),
    target_tech_stack=["Python", "FastAPI", "PyTorch", "PostgreSQL"],
    system_boundary=(
        "One FastAPI inference service and one PostgreSQL database. "
        "Out of scope: bank ERP sync, e-Tax XML signing, distributed GPU clusters."
    ),
    walking_skeleton=[
        "POST /invoices accepts parsed line items and stores raw extractions in PostgreSQL",
        "Validate subtotal + 7% VAT == grand_total and route mismatches to needs_review",
        "Add idempotent file SHA-256 deduplication so re-uploading an invoice does not duplicate rows",
        "Expose GET /invoices/review for human correction and approval",
    ],
    contracts=(
        "`POST /invoices` accepts `{file_hash, vendor_tax_id, lines, vat_satang, total_satang}` "
        "and returns 200 `{id, status: 'verified' | 'needs_review'}` or 503 on DB error."
    ),
    database_schema=(
        "`invoices(id BIGSERIAL PRIMARY KEY, file_hash TEXT UNIQUE NOT NULL, status TEXT NOT NULL, "
        "total_satang BIGINT NOT NULL, created_at TIMESTAMPTZ)`; `invoice_lines(id BIGSERIAL, invoice_id BIGINT REFERENCES invoices)`."
    ),
    failure_modes=[
        FailureMode(
            failure="OCR misreads a digit so line items do not match the printed total",
            recovery="Arithmetic check flags status='needs_review' instead of writing an unverified ledger total",
        ),
        FailureMode(
            failure="The client retries the same invoice upload after a network drop",
            recovery="ON CONFLICT (file_hash) DO NOTHING returns the stored invoice id without duplicating lines",
        ),
    ],
    acceptance_tests=[
        "pytest: uploading an invoice whose VAT arithmetic fails sets status='needs_review'",
        "pytest: uploading the same file_hash 10 times produces exactly 1 row in invoices",
        "pytest: approving a reviewed invoice transitions status atomically to 'verified'",
    ],
    out_of_scope=["e-Tax Revenue Department submission", "Multi-tenant SSO", "Distributed model training"],
    difficulty="Junior",
)

_DEVOPS_FALLBACK = ProjectIdeaSpec(
    title="Zero-Downtime Env Config & Health Gate Runner",
    domain_industry="Internal developer tooling (Thailand)",
    core_problem=(
        "Small engineering teams break staging deployments with missing environment keys or unhealthy migrations. "
        "A lightweight release gate must validate config contracts and roll back traffic before switching active containers."
    ),
    target_tech_stack=["Python", "Docker", "PostgreSQL", "CI/CD"],
    system_boundary=(
        "One Python CLI/service and one PostgreSQL state store running locally via Docker Compose. "
        "Out of scope: Kubernetes operators, multi-cloud Terraform orchestration, service meshes."
    ),
    walking_skeleton=[
        "Parse a deployment manifest and verify all required environment keys are non-empty",
        "Run a pre-switch HTTP /health probe against a candidate Docker container",
        "Record each release attempt in releases with an atomic active pointer update",
        "Add automatic rollback to the previous release version when the smoke probe fails",
    ],
    contracts=(
        "CLI `gate deploy --manifest release.json` exits 0 on verified switch, 2 on config validation error, "
        "and 1 after rolling back on failed health checks."
    ),
    database_schema=(
        "`releases(id BIGSERIAL PRIMARY KEY, version TEXT NOT NULL, status TEXT NOT NULL, "
        "is_active BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ)` with a partial unique index on active=true."
    ),
    failure_modes=[
        FailureMode(
            failure="Candidate container passes build but fails /health during startup",
            recovery="Keep previous container active and mark candidate release status='ROLLED_BACK' in an independent transaction",
        ),
        FailureMode(
            failure="Deployment script crashes mid-switch",
            recovery="Partial unique index guarantees at most one active release row at any point",
        ),
    ],
    acceptance_tests=[
        "pytest: manifest with whitespace-only required secret exits 2 before launching any container",
        "pytest: failing health probe leaves previous release active and marks failed release ROLLED_BACK",
        "pytest: concurrent deploy triggers (asyncio.gather / threads) allow only 1 active release row",
    ],
    out_of_scope=["Kubernetes cluster autoscaling", "Multi-region DNS failover", "Secret vault HSM hardware"],
    difficulty="Junior",
)

FALLBACK_TITLES = frozenset(
    spec.title
    for spec in (
        _BACKEND_FALLBACK,
        _DATA_FALLBACK,
        _FRONTEND_FALLBACK,
        _FULLSTACK_FALLBACK,
        _AI_ML_FALLBACK,
        _DEVOPS_FALLBACK,
    )
)


class IdeationEngine(BaseGeminiService):
    """Generates one scoped ProjectIdeaSpec per role from its dominant market stack."""

    def __init__(
        self,
        api_key: Any = _UNSET,
        model: Optional[str] = None,
        rate_limit_delay: float = 4.0,
        client: Any = _UNSET,
        model_name: Optional[str] = None,
        provider: Optional[str] = None,
        anthropic_api_key: Any = _UNSET,
        anthropic_model: Optional[str] = None,
        anthropic_client: Any = _UNSET,
    ):
        resolved_provider = get_llm_provider(provider)
        resolved_anth_model = anthropic_model
        if resolved_provider == "anthropic" and not (resolved_anth_model or "").strip():
            resolved_anth_model = get_anthropic_model(task="ideation")
        super().__init__(
            api_key=api_key,
            model=model,
            rate_limit_delay=rate_limit_delay,
            client=client,
            model_name=model_name,
            provider=resolved_provider,
            anthropic_api_key=anthropic_api_key,
            anthropic_model=resolved_anth_model,
            anthropic_client=anthropic_client,
        )

    @staticmethod
    def is_fallback(spec: ProjectIdeaSpec) -> bool:
        """True when the spec is a curated offline archetype rather than a model-generated one."""
        return spec.title in FALLBACK_TITLES

    def generate_project_spec(
        self,
        target_role: str,
        tech_stack: List[str],
        domain_hint: Optional[str] = None,
        existing_titles: Optional[List[str]] = None,
        existing_domains: Optional[List[str]] = None,
    ) -> ProjectIdeaSpec:
        """
        Returns a model-generated spec, or a curated archetype when Gemini is
        unconfigured or unavailable (check with `is_fallback`).
        """
        if not self.client:
            logger.warning(f"[IdeationEngine] No {self.provider} API client configured; using curated archetype spec.")
            return self._build_fallback_spec(target_role, tech_stack, domain_hint)

        domain_clause = f"Business domain: {domain_hint}." if domain_hint else "Pick a fresh Thailand business domain where the problem genuinely occurs."
        exclusion_lines: List[str] = []
        recent_titles = [str(t).strip() for t in (existing_titles or []) if str(t).strip()][:30]
        if recent_titles:
            exclusion_lines.append("Avoid repeating these existing titles: " + "; ".join(recent_titles))
        unique_domains: List[str] = []
        seen_domains: set[str] = set()
        for d in existing_domains or []:
            ds = str(d).strip()
            if ds and ds.lower() not in seen_domains:
                seen_domains.add(ds.lower())
                unique_domains.append(ds)
                if len(unique_domains) >= 15:
                    break
        if unique_domains:
            exclusion_lines.append("Avoid repeating these recent domains: " + "; ".join(unique_domains))
        exclusion_block = ("\n" + "\n".join(exclusion_lines)) if exclusion_lines else ""

        user_prompt = (
            f"Target role: {target_role}\n"
            f"Most requested stack in current Thailand job postings for this role: {', '.join(tech_stack)}\n"
            f"{domain_clause}"
            f"{exclusion_block}\n\n"
            "Design one entry-level/junior (0-2 years) portfolio project spec following the rules."
        )

        config = types.GenerateContentConfig(
            system_instruction=IDEATION_SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=ProjectIdeaSpec,
            temperature=0.7,
        )

        try:
            spec = self._generate(user_prompt, config, ProjectIdeaSpec)
        except DailyQuotaExhaustedError:
            spec = None
        if spec is None:
            logger.warning("[IdeationEngine] Gemini unavailable; using curated archetype spec.")
            return self._build_fallback_spec(target_role, tech_stack, domain_hint)

        if getattr(spec, "target_tech_stack", None):
            spec.target_tech_stack = clean_target_tech_stack(spec.target_tech_stack)

        return spec

    def _build_fallback_spec(
        self,
        target_role: str,
        tech_stack: List[str],
        domain_hint: Optional[str] = None,
    ) -> ProjectIdeaSpec:
        """Curated archetype for offline use or API outages, picked by role."""
        role_lower = target_role.lower()
        if "fullstack" in role_lower or "full stack" in role_lower or "full-stack" in role_lower:
            base = _FULLSTACK_FALLBACK
        elif "ai" in role_lower or "ml" in role_lower or "vision" in role_lower:
            base = _AI_ML_FALLBACK
        elif "devops" in role_lower or "cloud" in role_lower or "platform" in role_lower:
            base = _DEVOPS_FALLBACK
        elif "data" in role_lower:
            base = _DATA_FALLBACK
        elif "frontend" in role_lower:
            base = _FRONTEND_FALLBACK
        else:
            base = _BACKEND_FALLBACK
        if domain_hint:
            return base.model_copy(update={"domain_industry": domain_hint})
        return base.model_copy(deep=True)
