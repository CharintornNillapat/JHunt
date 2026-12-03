# Task Ledger: JHunt Market Intelligence & Portfolio Ideation Platform

> **Tracking Document**: Maintained across all execution phases.
> **Last Updated**: 2026-11-30

---

## 1. Project Overview & Architectural Vision
Elevate `JHunt` from a keyword scraper and Telegram alerter into a production-grade, end-to-end **Job Market Intelligence & Portfolio Ideation Platform** focused on the Thailand tech market.

### Core Modules
- `src/scraper`: JobsDB / SEEK API extraction clients.
- `src/storage`: Local SQLite persistence (`data/market.db`) & state management.
- `src/extractor`: Gemini API client with Pydantic schema validation.
- `src/analyzer`: Skill frequency & co-occurrence matrix clustering.
- `src/generator`: Portfolio ideation engine & Jinja2 Markdown blueprint exporter.
- `src/notifier`: HTML-escaped Telegram notification dispatcher.

---

## 2. Phased Roadmap & Task Checklist

### Phase 0: Environment Audit & Project Governance Setup
- [x] Inspect existing `JHunt` codebase (scraper logic, Telegram dispatcher, configs, dependencies).
- [x] Review and update existing `CLAUDE.md` to reflect new architecture standards, coding guidelines, cost boundaries, and module boundaries.
- [x] Ensure directory `docs/contexts/` exists.
- [x] Create `docs/contexts/task-ledger.md` containing the structured roadmap and actionable checklist.
- [x] Verify `.gitignore` ignores `data/*.db`, local caches, `.env`, and virtual environment artifacts.

### Phase 1: Data Contracts & Local Persistence
- [x] Define Pydantic schemas (`src/extractor/schemas.py`):
  - [x] `ExtractedJob`: `job_title`, `company`, `experience_level`, `must_have_skills`, `nice_to_have_skills`, `frameworks`, `databases`, `cloud_infra`, `tools`.
  - [x] `ProjectIdeaSpec`: `title`, `domain_industry`, `target_tech_stack`, `architecture_overview`, `core_features`, `database_schema`, `engineering_challenges`, `difficulty`.
- [x] Implement SQLite database layer (`src/storage/db.py`):
  - [x] Table schemas: `jobs`, `skills_extracted`, `generated_projects`.
  - [x] Methods: `job_exists(job_id)`, `save_job()`, `get_unprocessed_jobs()`, `save_extracted_skills()`, `get_top_skill_cooccurrences()`, `record_generated_project()`.
- [x] Update `environment.yml` with `pydantic>=2.0`, `jinja2>=3.1`, and `google-genai`.
- [x] Verify unit tests in `tests/test_storage.py` (8 passing unit tests covering schema validation, SQLite CRUD, duplicate prevention, and co-occurrences).

### Phase 2: LLM Extraction Pipeline
- [x] Implement text sanitization (`src/extractor/text_sanitizer.py`): strip boilerplate, benefits, and legal copy to conserve token quota while preserving Thai and English technical keywords.
- [x] Implement Gemini API client wrapper (`src/extractor/llm_extractor.py`) using `google-genai` SDK with exponential backoff and rate-limit handling for free-tier quotas.
- [x] Integrate structured output validation with Pydantic `ExtractedJob`.
- [x] Implement batch extraction queue runner `process_unprocessed_jobs()`.
- [x] Add unit tests in `tests/test_extractor.py` (9 passing tests verifying sanitization, mock Gemini responses, retries, and batch processing).

### Phase 3: Market Analysis & Tech Clustering
- [x] Implement role classification engine (`src/analyzer/role_classifier.py`): English & Thai regex heuristics with fallback to extracted tech stacks.
- [x] Implement schemas for market reporting and clustering (`src/analyzer/schemas.py`).
- [x] Implement cluster analyzer (`src/analyzer/cluster_analyzer.py`):
  - [x] Calculate frequency distributions of must-have, nice-to-have, frameworks, databases, and cloud tools.
  - [x] Compute a co-occurrence matrix to identify common paired stacks in Thailand (e.g. Go + Docker, Python + PostgreSQL).
  - [x] Extract dominant tech clusters per role (Backend, Frontend, Fullstack, Data, DevOps, AI/ML).
- [x] Expose package interface via `src/analyzer/__init__.py`.
- [x] Add unit tests in `tests/test_analyzer.py` (5 passing tests verifying role classifications, frequency metrics, co-occurrences, and dominant stack resolution).

### Phase 4: Autonomous Project Spec Generator & Exporter
- [x] Create Jinja2 / Markdown template (`src/generator/templates/project_spec.md.jinja`): YAML frontmatter, business context, architecture overview, DB schema, and engineering interview challenges.
- [x] Implement ideation engine (`src/generator/ideation_engine.py`): Gemini structured output prompt synthesis, anti-toy constraints, Thailand industry alignment, and deterministic fallback models.
- [x] Implement markdown exporter (`src/generator/markdown_exporter.py`):
  - [x] Target directory: `C:\Users\MRmar\Desktop\Mid years projects\Ideas\Real-world-tech-industrial-insight-for-building-project` (using `pathlib.Path(r"...")`).
  - [x] Filesystem-safe slug naming: `YYYY-MM-DD_<role-slug>_<project-slug>.md`.
  - [x] Persists generated project records into SQLite `generated_projects` table.
- [x] Expose package interface and orchestrator via `src/generator/__init__.py`.
- [x] Add unit tests in `tests/test_generator.py` (8 passing tests verifying Jinja2 rendering, markdown writing, database logging, mock Gemini generation, and offline fallback).

### Phase 5: Pipeline Orchestration & Telegram Integration
- [x] Refactor `main.py` into a unified pipeline runner supporting CLI subcommands:
  - [x] `python main.py run --all` (Scrape -> Extract -> Save -> Notify Telegram -> Generate Ideation -> Export MD, with default fallback when no args provided for GitHub Actions compatibility).
  - [x] `python main.py alert` (Fast path: legacy scraping and Telegram alerting only).
  - [x] `python main.py analyze` (Offline path: analytics and blueprint generation from SQLite DB without re-scraping).
- [x] Implement Telegram Market Intelligence Brief formatter (`send_market_brief`) in `src/notifier/telegram_notifier.py`.
- [x] Maintain root `notifier.py` and `src/scraper/` backwards compatibility shims.
- [x] Add unit and integration tests in `tests/test_cli.py` (11 passing tests verifying CLI parsing, routing, and pipeline execution).
- [x] Verify legacy Telegram alert compatibility without breaking changes.

### Phase 6: Dry Run, Testing & Documentation
- [x] Run end-to-end integration test on a sample set of job postings (`python main.py run --all --limit 3`).
- [x] Verify SQLite persistence in `data/market.db` (161 jobs stored, 2 generated projects tracked).
- [x] Verify generated Markdown file writes successfully to the target Windows path:
  `C:\Users\MRmar\Desktop\Mid years projects\Ideas\Real-world-tech-industrial-insight-for-building-project\2026-10-10_backend-engineer_idempotent-payment-orchestrator-promptpay-webhook-engine.md`.
- [x] Perform documentation overhaul on `README.md` (architecture flow, engineering highlights, CLI guide, setup instructions).
- [x] Run complete repository test suite (`python -m unittest discover tests`: 41 tests passing).
- [x] Update `docs/contexts/task-ledger.md` with final execution status (100% Complete).

### Phase 7: Scale, Performance & Cloud Architecture Upgrades
- [x] **Database Performance Indexing**: Added idempotent B-Tree indexes on `skills_extracted`, `jobs`, and `generated_projects` across SQLite and Turso.
- [x] **Prompt Optimization**: Deterministic pre-cleaning and truncation for job descriptions in `src/extractor/text_sanitizer.py`.
- [x] **CI Acceleration**: Migrated GitHub Actions workflow (`scraper_cron.yml`) to `uv` (`astral-sh/setup-uv@v5`), cutting CI runner startup time to sub-5s.
- [x] **Frontend Code-Splitting**: Dynamic import of Recharts in `web/` with dark Obsidian loading skeleton.
- [x] **Storage SSoT Migration**: Established Turso (LibSQL over HTTPS) as Single Source of Truth for production data ingestion, with SQLite fallback, eliminating CI runner SQLite cache.
- [x] **LLM Gateway Timeout Resilience**: Classified HTTP 504, 502, 500, and DEADLINE_EXCEEDED as transient errors in `gemini_client.py` and triggered immediate fallback to `gemini-2.5-flash` with exponential backoff.
- [x] **Self-Healing Turso Schema Migration**: Implemented dynamic column migration (`skill` -> `skill_name`, `category`) and non-blocking isolated index execution in `turso_client.py`.
- [x] **Dynamic SSR & Analytics Resilience**: Enabled dynamic SSR on `/analytics` (`dynamic = 'force-dynamic'`, `revalidate = 0`, `fetchCache = 'force-no-store'`), eliminating build-time SSG empty-state caching; added structured diagnostics, null-safe experience filter, and query fallback in `web/src/lib/turso.ts`.
- [x] Comprehensive test suite expanded to 102 tests with 100% pass rate.

### Remediation Plan (2026-10-12)

#### Phase 0: Immediate Emergency & Data Integrity Fixes (P0)
- [x] **Task 0.1: ID Continuity Migration & State Compatibility** (Turso migration applied on live database; state_manager updated).
- [x] **Task 0.2: Enforce Turso as Single Source of Truth in CI** (`JHUNT_REQUIRE_TURSO=1`).
- [x] **Task 0.2.1: Task 0.2 review fixes; keep the Turso URL out of logs**
- [x] **Task 0.3: Restore CI Log Observability** (`PYTHONUNBUFFERED=1`).
- [x] **Task 0.4: Restore Scraper Keyword Coverage** (Track `keyword_count >= limit`).
- [x] **Task 0.5: Prevent Ingestion Queue Starvation** (`ORDER BY created_at DESC`).

#### Phase 1: Reliability, Data Quality & LLM Pipeline (P1)
- [x] **Task 1.1: Salary Parser Precision & Noise Rejection** (Keyword window + local currency/period).
- [x] **Task 1.2: Historical Salary Backfill** (Query unparsed jobs, parse with parse_salary, batch-update Turso/SQLite).
- [x] **Task 1.3: Structural Error Classification** (Stop retrying Pydantic errors on 500/1500).
- [x] **Task 1.4: Schema & Index Reconciliation** (Align role index on generated_projects).
- [x] **Task 1.5: Blueprint Logic & Exporter Fixes** (Interleaving tests, strip '..').

#### Phase 2: Analytics Rollup & Web Optimization (P2 / P3)
- [x] **Task 2.1: Pre-Aggregated Rollup Table** (`skill_stats` populated on pipeline completion).
- [x] **Task 2.2: Statistically Honest Telemetry** (Enforce `currency = 'THB'`, sample size floor $n \ge 5$, sample badges, 0% floor removed).
- [x] **Task 2.3: ISR Caching & On-Demand Revalidation** (`export const revalidate = 3600;` on `/` & `/analytics`, `/api/revalidate`, CI step 8).
- [x] **Task 2.4: Eliminate Duplicate Client Mount Query & API Memoization** (Skip initial mount fetch, 10-min TTL in `turso.ts` and `route.ts`).

#### Phase 3: Performance & UX Polish (P3)
- [x] **Task 3.1: Web Performance & Interactive UX Polish** (Lazy Three.js hero canvas, click-to-filter tech tags, sticky TOC with scroll-spy, 1-click role presets).
- [x] **Task 3.2: Adaptive Device Performance & Keyboard UX** (Scale Three.js particles on mobile, bounded LRU cache on `/api/skill-gap`, global `/` and `Esc` search shortcuts).
- [x] **Task 3.3: Skill Gap UX Polish: Visual ROI Delta & Compact Mobile HUD** (Dynamic ROI reach delta badge and RadialGauge pulse, unlocked blueprint callouts, and compact mobile HUD reflow).
- [x] **Task 3.4: Code Snippet Clipboard & Blueprint Deep-Linking UX** (Line count metadata, robust clipboard copy with fallback, heading anchor link sharing `#`, hash synchronization, and sticky share button).
- [x] **Task 3.5: Market Analytics Interactive Category Filter & Data Export** (WAI-ARIA cluster filter tabs, responsive panel isolation/expansion, and client-side CSV/JSON data export).
- [x] **Task 3.6: OpenGraph Social Metadata, Dynamic Titles & Web Manifest** (Next.js 16 viewport, dynamic title template `%s | JHunt`, OpenGraph article/website cards, Twitter summary cards, `/manifest.webmanifest`, `/robots.txt`, and `/sitemap.xml`).

#### Phase 4: Architecture, Pipeline Hardening & Solo Depth (P4)
- [x] **Task 4.1: Blueprint Provenance & Source Attribution** (`source`/`provenance` tracking for LLM vs offline fallback in schema, storage, generator, and web badges).
- [x] **Task 4.2: Actionable Solo Blueprint Schema Depth** (`acceptance_tests`, `walking_skeleton`, and `out_of_scope` in schemas, ideation prompt, fallback archetypes, exporter, and dark-themed checklist UI).
- [x] **Task 4.3: Deterministic Dependency Lockfile via uv pip compile** (Universal lockfile `requirements.lock` compiled with `--universal`, `AGENTS.md` setup commands updated, hermetic test suite passing).

#### Phase 5: Production Operations, Automation & Reliability (P5)
- [x] **Task 5.1: CI Lockfile Integration in .github/workflows/scraper_cron.yml** (Pin CI uv dependency caching and installation to requirements.lock, align README setup commands).
- [x] **Task 5.2: Desktop Web Reading & Study Refinements** (A4 print stylesheet, page-break hygiene, dark-to-light theme inversion, keyboard shortcuts cheat sheet modal with `?`, `p`/`Ctrl+P`, `Esc`).
- [x] **Task 5.3: JobsDB Scraper Detail Page Fetch for Unseen Jobs** (SEEK REST detail endpoint integration for newly discovered jobs, known_ids optimization, resilient error fallback, and rate throttling).

#### Phase 6: Design System, Craftsmanship & UI Polish (P6)
- [x] **Task 6.1: Shell, Theme, Cards & Blueprint Reader Design Polish** (Obsidian semantic tokens, typography smoothing, custom scrollbars, backdrop-blur sticky navbar and sub-header, dual-sheen tactile SpotlightCard, refined markdown hierarchy, and accessible shortcuts modal).
- [x] **Task 6.2: Blueprint Catalog Interactive Filtering & Search UX Polish** (Real-time telemetry matching counter, category counts with tabular numerals, cyan glow search focus ring, active tag pills, min-h container layout shift protection, and tactile empty state recovery).
- [x] **Task 6.3: Market Analytics & Skill Gap Matcher Telemetry Polish** (Flattened card hierarchy, font-mono tabular numerals across salary and market reach metrics, restrained RadialGauge stroke, tabular compensation benchmark breakdown, tactile category tabs, and Obsidian loading skeleton).

#### Phase 7: Build & Dependency Hygiene (P7)
- [x] **Task 7.1: Lockfile Compiled for CI Python 3.11** (`requirements.lock` recompiled with `--python-version 3.11` so sphinx forks to 9.0.4 below 3.12; AGENTS.md compile command updated; lockfile/CI version guard test).
- [x] **Task 7.2: JobsDB Detail Fetch Circuit Breaker & Per-Run Dedupe** (Breaker trips after 3 consecutive detail failures per `scrape()` run and skips remaining detail requests and sleeps with teaser fallback; job IDs deduped before detail fetch across keywords; fixes CI run 38710734201 budget exhaustion).
- [x] **Task 7.3: Workflow Rule Hygiene** (Verdicts unified to APPROVED / CHANGES REQUESTED; herdr spec location and SPEC DONE stop point; bookkeeping and legacy review file rules; Builder execution strategy; AGENTS.md map and ledger date corrected; em dashes removed).
- [x] **Task 7.3.1: Review Format Merge & Ignored-Target Check** (Duplicate ledger line removed from 02_build CONTEXT; 03_review CONTEXT gains Step 0 `git check-ignore -v` check; review.md Output replaced by a pointer so the 03_review schema is the only report format, with typical misses, production SQL check, non-blocking list, rule candidates and paste-ready fix block moved in).
- [x] **Task 7.3.2: Scope Check Catches New Files** (Scope checks in 03_review CONTEXT, 02_build CONTEXT and task.md Step 5 also run `git status --porcelain --untracked-files=all`; unlisted new untracked files are blocking, except bookkeeping files and the task's own spec and review files; Gate 5 human-run Turso write line reworded).
- [x] **Task 7.4: Pre-Deploy Web Hygiene** (Added `web/src/lib/site-url.ts` with `getSiteUrl()` and removed `jhunt.vercel.app` fallback from `layout.tsx`, `robots.ts`, and `sitemap.ts`; removed database URL interpolation from `web/src/lib/turso.ts` startup log; documented `NEXT_PUBLIC_APP_URL` and `REVALIDATE_TOKEN` in `web/.env.example`; aligned `README.md` test counts, HTTP 500 transient list, and ISR rendering description; updated `HANDOFF.md`; added 8 hermetic tests in `tests/test_web_hygiene.py`).
- [x] **Task 7.5: Next.js Security Upgrade, Revalidate Route Hardening, Gemini Error Classification & Root Package Cleanup** (Upgraded `next` and `eslint-config-next` to `16.4.6` in `web/package.json` and `web/package-lock.json`; added `web/src/lib/revalidate-auth.ts` with trimmed `REVALIDATE_TOKEN` and SHA-256 `timingSafeEqual` verification and stripped raw error text from `web/src/app/api/revalidate/route.ts` 500 responses; refactored `src/extractor/gemini_client.py` to structural HTTP status / enum / timeout-exception classification without digit-searching `str(err)`; removed root `package.json` and `package-lock.json`; updated/added 13 hermetic tests across `tests/test_extractor.py`, `tests/test_generator.py`, and `tests/test_web_hygiene.py`).
- [x] **Task 7.6: Broad Entry-Level Keywords, Strict Junior Filtering (0-2 Yrs), Blueprint Rotation & Deduplication, and Skill Stats Hygiene** (Added `src/extractor/seniority.py` with boundary-safe EN/TH seniority exclusion and `is_excluded_experience_level`; updated `state_manager.py`, `gemini_filter.py` (0-2 yrs), and `src/extractor/llm_extractor.py` to skip senior-titled queued jobs; added `JobsDBScraper.MAX_DETAIL_FETCHES = 60` budget guard; expanded `DEFAULT_KEYWORDS` and `DEFAULT_TITLE_FILTER`, moved `run_full_pipeline` filtering before `save_jobs()`, and added 6-role `select_next_role` rotation in `main.py` and `.env.example`; updated `src/generator/ideation_engine.py` with 0-2 yr Junior difficulty, `clean_target_tech_stack`, diversity prompts/temperature 0.7, and 6-role fallbacks, plus fuzzy title deduplication in `src/generator/markdown_exporter.py`; expanded `canonicalize_skill_name` and excluded Senior/Lead/Non-Tech and senior-titled jobs in `src/storage/schema.py`, `db.py`, and `turso_client.py`; added 18 hermetic tests across `tests/`, passing 247/247).
- [x] **Task 7.7: Web Analytics 0% Chart Fix, Skill Canonicalization, Blueprint Deduplication & Entry-Level Filtering** (Created pure erasable TypeScript helper module `web/src/lib/market-helpers.ts` with boundary-safe EN/TH seniority filtering, expanded `canonicalizeSkill` parity, non-engineering compensation exclusion, blueprint tech-stack cleaning, non-zero `computeSkillPercentage`, weighted `mergeSkillStatsRows`, and normalized/overlap-aware `dedupeProjects`; updated `web/src/lib/turso.ts` to use Entry/Junior analyzed-job denominators instead of raw `jobs` count, deduplicate blueprints consistently between `/` and `/analytics`, expand `FALLBACK_BLUEPRINT_TITLES` to all 6 archetypes, and enforce Senior/Lead/title exclusions + alias-merged salaries in `getMarketAnalytics` and `getSkillGapBaseData`; updated `web/src/app/analytics/page.tsx` telemetry copy; added 10 hermetic source and Node v24 tests in `tests/test_web_hygiene.py`, passing 257/257 Python/Node tests plus `npm run lint` and `npm run build`).
- [x] **Task 7.8: Pre-Wired Anthropic (Claude Haiku 5.5) Provider Support (Opt-In, Disabled by Default) & HANDOFF Update** (Created zero-dependency `src/extractor/anthropic_client.py` using `requests` and `pydantic.TypeAdapter` with forced `tool_use`, wrapper support for `list[Model]`, structural transient classification (`429, 500, 502, 503, 504, 529` and timeouts), fallback model switching, circuit breaker, and API-key redaction; updated `src/extractor/gemini_client.py`, `src/generator/ideation_engine.py` (`ANTHROPIC_IDEATION_MODEL` support), `gemini_filter.py` (40-job batch fail-open scorer), `main.py` (`get_config()` and extractor/ideation wiring), `.env.example`, and git-excluded `HANDOFF.md` while keeping `LLM_PROVIDER=gemini` as the untouched default; updated `tests/test_cli.py` and added 12 hermetic tests in `tests/test_anthropic_client.py`, passing 269/269 tests with zero em dashes).
- [x] **Task 7.9: Analytics Redesign, Consistent Denominators, Role Filters, Stack Sync & Plain-English Telemetry** (Overhauled `web/src/lib/market-helpers.ts` with `GENERIC_NOISE_SKILLS` / `isGenericNoiseSkill`, `.NET` framework reclassification + language-leakage guards, `Data Analytics` merge, EN/TH `MARKET_ROLES` / `classifyJobRole`, `aggregateMarketRows` producing consistent denominators, role-filtered metrics, and THB salary min/max/avg with `sample_count >= 5`, plus noise-filtered `mergeSkillStatsRows`; updated `web/src/lib/turso.ts` to aggregate live Entry/Junior rows via `aggregateMarketRows` while preserving `skill_stats` fallback, filter `getSkillGapBaseData` with `!isGenericNoiseSkill`, start `calculateSkillGap` from empty stack `[]`, and drop `0%` blueprint matches; added client coordinator `web/src/components/AnalyticsWorkspace.tsx`; redesigned `web/src/components/SkillGapMatcher.tsx`, `web/src/components/AnalyticsCharts.tsx` (removed `recharts` pie chart, unified `Market Demand Explorer` with role pills, tabs, `+ Add`/`In Stack` sync, CSV/JSON export, and unified `Entry/Junior Compensation Benchmarks`), `web/src/components/AnalyticsSkeleton.tsx`, and `web/src/app/analytics/page.tsx` (removed hardcoded `259` and jargon); added 11 hermetic source and Node v24 tests in `tests/test_web_hygiene.py`, passing 280/280 Python/Node tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.9.1: Surgical Hotfix for Non-Existent `s.skill` SQL Column in `web/src/lib/turso.ts`** (Removed non-existent `s.skill` column from the `SELECT ... FROM skills_extracted s LEFT JOIN jobs j` queries in both `getMarketAnalytics()` and `getSkillGapBaseData()` inside `web/src/lib/turso.ts` so primary joined salary/title queries no longer fail with `no such column: s.skill` and fall back to legacy `SELECT * FROM skills_extracted`; added hermetic `TestTursoSqlSchemaParity` regression test in `tests/test_web_hygiene.py` executing real SQL queries extracted from `turso.ts` against in-memory SQLite initialized with `src.storage.schema.SCHEMA_STATEMENTS`, passing 281/281 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.10: JobThaiScraper Hygiene, `--sources` CLI Flag, JobsDB Default Disable & CI/Local Source Split** (Added boundary-safe `is_industrial_noise_title()` with EN/TH software-rescue guard, `_normalize_id()`, pre-parse ID dedupe + noise drop, and `MAX_DETAIL_FETCHES = 60` budget guard to `src/scrapers/jobthai.py`; added `SCRAPER_REGISTRY`, `DEFAULT_SOURCES = ("jobthai", "blognone")`, and `parse_sources()` in `src/scrapers/__init__.py` keeping `jobsdb` opt-in via `--sources jobsdb`; added `SCRAPER_SOURCES` env support and `--sources` CLI validation/routing for `run` and `alert` in `main.py`; updated `.github/workflows/scraper_cron.yml` to run `main.py run --all --limit 30 --sources jobthai` with default `gemini` provider; updated 2 default-factory assertions and added 12 hermetic tests across `tests/test_scrapers.py` and `tests/test_cli.py`, passing 293/293 tests with zero em dashes).
- [x] **Task 7.11: `/jobs` Board with Original Posting Links & Live Job Matches in `Check Your Stack`** (Added pure zero-import `sanitizeExternalUrl()` allowing only `http:`/`https:`, `normalizeJobSource()`, `parseSkillsQueryParam()`, `filterJobPostings()`, and `rankMatchingJobs()` in `web/src/lib/market-helpers.ts`; extended `web/src/lib/skill-gap-types.ts` with `MatchedJob` / `matchedJobs`; added parameterized `getJuniorJobPostings()` and expanded `getSkillGapBaseData()` + `calculateSkillGap()` in `web/src/lib/turso.ts` with verified `src/storage/schema.py` columns and `NOT IN ('non-tech', 'senior', 'lead')`; created ISR `/jobs` route `web/src/app/jobs/page.tsx` wrapping client `web/src/components/JobsExplorer.tsx` in `<Suspense fallback={<JobsSkeleton />}>` (`web/src/components/JobsSkeleton.tsx`) with search/role/source/skill/THB-salary filters, 20-item pagination, and sanitized external links (`target="_blank" rel="noopener noreferrer"`); updated `web/src/components/Navbar.tsx`, `web/src/app/sitemap.ts`, `web/src/app/api/revalidate/route.ts`, and `web/src/components/SkillGapMatcher.tsx` (`Top Matching Jobs` + `/jobs?skills=` handoff); added 10 hermetic source, SQLite-schema, and Node v24 tests in `tests/test_web_hygiene.py`, passing 303/303 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.12: Home & Blueprint Reader UX Polish, React #418 Fix, DevOps Category Fix & CI Hygiene** (Updated `web/src/lib/format.ts` with UTC-normalized `formatDate()`, mutually exclusive/exhaustive `classifyBlueprintCategory()` covering `CLOUD_DEVOPS`, and `stripBlueprintLeadMetadata()`; removed `Obsidian Hub // V2` from `web/src/components/Navbar.tsx` while preserving Task 7.11 `/jobs` link; updated `web/src/app/page.tsx` Hero to plain-English junior-friendly copy; added `Cloud & DevOps` tab, unified single `aria-live` counter, removed `/` badge and `#SPEC-XXXX` debug tags, renamed provenance badges to `Market-Based`/`Starter Guide`, and renamed CTA to `View Blueprint` in `web/src/components/BlueprintCatalog.tsx`; fixed React `#418` nested `<pre>` in `web/src/components/BlueprintReader.tsx`, stripped duplicate lead metadata blockquote, removed debug fields and `?` modal, updated mobile label to `Copy`/`Copy Markdown`, added 1-line section explainers, and linked to `/jobs?skills=...` + `/analytics`; parsed JSON stacks via `parseTechStack()` in `web/src/app/blueprints/[id]/page.tsx`; added POSIX fallback `Path("data/exported_blueprints")` and `OBSIDIAN_VAULT_PATH` support in `src/generator/markdown_exporter.py`; upgraded `.github/workflows/scraper_cron.yml` to Node 24 actions `@v6`/`@v5`/`@v7` while preserving `--sources jobthai` and `gemini` default; added 9 hermetic tests across `tests/test_web_hygiene.py` (+7) and `tests/test_generator.py` (+2), passing 312/312 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.13: Igloo.inc + COBE 3D Dotted Globe Hero Upgrade (`ThreeCanvas.tsx`)** (Created pure zero-import erasable TS module `web/src/lib/globe-math.ts` exporting `BANGKOK_HUB`, `TECH_HUBS`, `latLonToVector3`, `computeInitialGlobeRotation`, `generateFibonacciSpherePoints`, and `computeArcControlPoint`; rebuilt `web/src/components/ThreeCanvas.tsx` with `THREE.FogExp2`, responsive desktop right-offset / mobile centered+dimmed placement, WebGL1/2 GLSL `ShaderMaterial` Fibonacci dotted globe + Fresnel atmosphere shell, faceted `IcosahedronGeometry` wireframe, 2 counter-rotating orbit rings, Bangkok beacon + radar pulse, 5 `QuadraticBezierCurve3` orbital tech-hub arcs with animated packets, ambient motes, heavy `0.045` mouse lerp, `try/catch` WebGL fallback, static `prefers-reduced-motion: reduce` frame, dual `IntersectionObserver` + `visibilitychange` pause, and full GPU disposal; updated `web/src/app/page.tsx` Hero with `isolate`, `z-0`, left-side desktop scrim `z-[5]`, and `relative z-10` content; added 6 hermetic Node v24 & hygiene tests in `tests/test_web_hygiene.py`, passing 318/318 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.14: Full-Page WebGL Experience (`monopo` x `Dogstudio` x `Unicorn`) & Translucent Glass UI** (Added `RouteMoodKey`, `RouteMood`, `ScrollCameraRig`, `getRouteMood()`, and `computeScrollCameraRig()` to `web/src/lib/globe-math.ts`; created SSR-safe client wrapper `web/src/components/GlobalWebGLStage.tsx` (`ssr: false`) mounted once in `web/src/app/layout.tsx` on `bg-[#05070d]` and removed duplicate canvas/light-beam; upgraded `web/src/components/ThreeCanvas.tsx` to persistent `fixed inset-0 z-0 print:hidden` stage with route-aware mood lerping via `usePathname()`, Layer 0 clip-space domain-warped silk aurora + cursor distortion (`uMouse`, `uMouseVel`) + diagonal volumetric rays + 1/255 film-grain dither with strict GLSL `edge0 < edge1` `smoothstep` and `max(..., 0.0001)` `pow` clamping, scroll-choreographed 3D globe rig, and full lifecycle disposal; added `.glass-surface` and `@media print` `canvas` hide rule in `web/src/app/globals.css`; created SSR-safe `web/src/components/ScrollReveal.tsx`, upgraded `web/src/components/SpotlightCard.tsx` to frosted glass `bg-[#0a0c12]/62 backdrop-blur-xl` + pointer-only 3D micro-tilt (`±2.5deg`), upgraded `web/src/components/Navbar.tsx` to floating glass pill header keeping `/jobs` and brand clean, and updated `web/src/app/page.tsx`, `web/src/app/jobs/page.tsx`, `web/src/app/analytics/page.tsx`, and `web/src/components/BlueprintReader.tsx` for full-page translucent depth + `bg-[#090b10]/80` dark frosted reader card; added 6 hermetic Node v24 & hygiene tests in `tests/test_web_hygiene.py`, passing 324/324 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.15: Studio-Grade Visual Overhaul (Bloom/Chromatic Post-Processing, Mouse Repulsion, UI-WebGL Pulse Bus, Magnetic Cursor, Editorial Hero & Bento Grid)** (Created SSR-safe pulse event bus `web/src/lib/webgl-events.ts` (`JHUNT_WEBGL_PULSE_EVENT`, `dispatchWebGLPulse`), updated `getRouteMood()` in `web/src/lib/globe-math.ts` with 4 distinct route palettes including indigo/warm-amber `/analytics`, and upgraded `web/src/components/ThreeCanvas.tsx` with `try/catch`-guarded `EffectComposer` + `RenderPass` + `UnrealBloomPass` + Chromatic Aberration & Film Grain `ShaderPass` + `OutputPass`, vertex-displaced Fresnel shell, 160/60 mouse-repelling particle swarm, boosted volumetric rays, and UI pulse listener + complete disposal while strictly enforcing GLSL `smoothstep` `edge0 < edge1` and `pow(max(..., 0.0001))`; created SSR-safe `web/src/components/MagneticCursor.tsx`, `web/src/components/KineticMarquee.tsx`, and `web/src/components/RouteTransition.tsx`; upgraded `web/src/components/SpotlightCard.tsx` (`±6.5deg` tilt, `translateY(-6px)`, `280px/360px` glow, `iridescent-border`, pulse emit), `web/src/components/Navbar.tsx` (top clearance veil), `web/src/app/layout.tsx` (`<MagneticCursor />` + `<RouteTransition />`), `web/src/app/globals.css` (`marquee-scroll`, `hero-line-reveal`, `iridescent-spin`, `route-fade-in`, print hide for `[data-custom-cursor]`), `web/src/app/page.tsx` (removed scrim wall & `border-b`, added soft radial vignette `z-[5]`, editorial `clamp` display headline with stroke & masked reveal, magnetic CTAs, `KineticMarquee`, `scroll-mt-24`), `web/src/components/BlueprintCatalog.tsx` (`lg:col-span-2` Featured Bento card + `filter-change` pulse), and `web/src/components/SkillGapMatcher.tsx` (`skill-change` pulse); added 6 hermetic Node v24 & hygiene tests in `tests/test_web_hygiene.py`, passing 330/330 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.15.1: Production P0 WebGL Shader Precision Hotfix, Deep Obsidian Black-Point & Studio Polish** (Removed all 4 `precision mediump float;` declarations in `web/src/components/ThreeCanvas.tsx` to resolve the vertex/fragment `uPulse` uniform precision mismatch, calibrated linear-space `baseObsidian` (`vec3(0.0022, 0.0032, 0.0075)`) + linearized backdrop colors (`uColorA * uColorA` / `uColorB * uColorB`), tuned `UnrealBloomPass` (`threshold: 0.78`, `strength: 0.36`, `radius: 0.48`), `uGrainAmount: 0.016`, and `FogExp2(..., 0.009)`; updated `web/src/components/KineticMarquee.tsx` to translucent frosted glass `bg-[#06080f]/45` + `border-white/10`; added pure `extractProblemExcerpt()` + highlight strip + up to 7 pills + `/jobs?skills=` footer link to the Featured Bento card in `web/src/components/BlueprintCatalog.tsx`; increased `web/src/components/MagneticCursor.tsx` ring lerp to `0.34` and removed `transform` from CSS transition classes; added `aria-label="GitHub"` and `h-24` clearance veil in `web/src/components/Navbar.tsx`; boosted muted secondary text contrast on `web/src/app/page.tsx`, `web/src/app/analytics/page.tsx`, and `web/src/components/BlueprintReader.tsx`; added 4 hermetic regression tests in `tests/test_web_hygiene.py`, passing 334/334 tests plus zero-warning `npm run lint` and `npm run build` with zero em dashes).
- [x] **Task 7.16: Remove Running KineticMarquee + GPU Smoothness Optimization** (Deleted `web/src/components/KineticMarquee.tsx` and removed it from `web/src/app/page.tsx` while preserving Hero `<h1>` trailing space; replaced heavy `backdrop-blur-xl` / `backdrop-blur-md` across cards, panels, hero CTAs, navbar veil, and `MagneticCursor` with calibrated translucent dark studio surfaces and `backdrop-blur-md` retained on `Navbar` pill; replaced `transition-all` and permanent `will-change` in `ScrollReveal.tsx`, `SpotlightCard.tsx`, `Navbar.tsx`, and `page.tsx`; added on-demand rAF stop/start and scroll-invalidated `getBoundingClientRect()` caching in `MagneticCursor.tsx`; capped `ThreeCanvas.tsx` DPR at `1.25` desktop / `1.0` mobile with `antialias: false`, `powerPreference: "default"`, half-res `UnrealBloomPass`, 15% mobile beacon scale reduction, and pre-allocated `tmpPacketPos` to eliminate per-frame packet GC; updated 4 hygiene assertions and added 5 Task 7.16 tests in `tests/test_web_hygiene.py`, passing all 339/339 unit tests, zero-warning `npm run lint`, and `npm run build` with zero em dashes).

---

## 3. Operational Guardrails Log
- **Cost Policy**: 100% Free Tier (Python stdlib, SQLite, Turso Starter/Free, Google GenAI Free Tier).
- **Pathing Policy**: Always use `pathlib.Path(r"...")` for Windows filesystem operations.
- **Single Developer Constitution**: `CLAUDE.md` is strictly maintained; no `GEMINI.md` is created.
