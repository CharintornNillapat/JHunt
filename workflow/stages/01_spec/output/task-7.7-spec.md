# Task 7.7 Spec: Web Analytics 0% Chart Fix, Skill Canonicalization, Blueprint Deduplication & Entry-Level Filtering

## 1. Metadata & References

- **Task ID**: 7.7
- **Date**: 2026-11-30
- **Baseline**: Commit `bb6c464` with uncommitted **Task 7.6** (`APPROVED`) changes in the working tree. Baseline hermetic test suite: 247 tests passing (`uv run python -m unittest discover tests`).
- **Working-Tree Separation (Task 7.6 vs Task 7.7)**:
  - **Task 7.6 files already in working tree (DO NOT revert, commit, or modify in Task 7.7)**:
    - Untracked: `src/extractor/seniority.py`, `workflow/stages/01_spec/output/task-7.6-spec.md`, `workflow/stages/03_review/output/task-7.6-review.md`
    - Modified: `.env.example`, `gemini_filter.py`, `main.py`, `state_manager.py`, `src/extractor/llm_extractor.py`, `src/generator/ideation_engine.py`, `src/generator/markdown_exporter.py`, `src/scrapers/jobsdb.py`, `src/storage/db.py`, `src/storage/schema.py`, `src/storage/turso_client.py`, `tests/test_analyzer.py`, `tests/test_cli.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_scrapers.py`, `tests/test_state_manager.py`, `tests/test_storage.py`
  - **Shared bookkeeping files (preserve Task 7.6 entries intact)**:
    - `docs/contexts/task-ledger.md` (keep Task 7.6 checked; add Task 7.7 entry under Phase 7)
    - `workflow/stages/02_build/output/build-report.md` (record Task 7.7 build report)
- **Target paths for Task 7.7** (the complete allowed list):
  - New: `web/src/lib/market-helpers.ts`
  - Edit: `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `tests/test_web_hygiene.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` that none of the Task 7.7 target paths are git-ignored.
- **Skills**: `antislop`, `antislop-code`, `antislop-copywriting`, `impeccable` (copy accuracy and honest telemetry labels on `/analytics`; no visual redesign or layout overhaul).

## 2. Goal

Fix the 0% chart denominator bug on `/analytics`, align TypeScript skill canonicalization, weighted salary merging, and Entry-level / Junior (0-2 years) filtering with Task 7.6, and deduplicate near-identical historical blueprints and tech stacks on read in `web/src/lib/`.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.7 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Zero new npm or Python dependencies. Do not modify `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `.github/workflows/`, `AGENTS.md`, or any Python `src/` file.
- **Web guidance**: Read `web/AGENTS.md` before editing `web/`. Keep `web/src/lib/market-helpers.ts` strictly erasable TypeScript with zero Next.js or `@libsql/client` imports so `tests/test_web_hygiene.py` can execute it directly in Node v24.
- **Repository invariants**:
  - Parameterized SQL only (never interpolate user input or secrets into SQL strings).
  - Respect live Turso `generated_projects` schema (`role` column only, never `target_role`; keep graceful `no such column: provenance` fallback).
  - Never log `TURSO_DATABASE_URL` or `TURSO_AUTH_TOKEN` (keep `web/src/lib/turso.ts:51` fixed log untouched).
  - Keep `export const revalidate = 3600;` on `/` and `/analytics`, `clearSkillGapCache()` working with `/api/revalidate`, and `n >= 5` THB salary sample floor.
  - Tests: 100% hermetic, zero network calls, zero live Turso access, `pathlib.Path` + `encoding="utf-8"`.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **Root cause of the `0%` chart bug on `/analytics`**:
   - `web/src/lib/turso.ts:184,191-194` queries `SELECT COUNT(*) AS total FROM jobs` (all ~6,106 raw scraped jobs ever stored, most of which have NOT had skills extracted yet because CI extracts `--limit 30` per day).
   - `web/src/lib/turso.ts:209-220` divides `skill_stats.job_count` (which counts only **extracted** jobs in `skills_extracted`, e.g. ~200-400 jobs where Docker appears ~25-30 times) by `totalJobsCount` (~6,106) and applies `Math.round((job_count / totalJobsCount) * 100)`. For `28 / 6106 * 100 = 0.46%`, `Math.round` produces `0%`, causing `Dominant Cloud Tier: Docker (0% of postings)` and `0%` across `Cloud & Containerization Share`, plus `0%-1%` on Persistence and Frameworks.
   - By contrast, the fallback path (`turso.ts:380-381`) divides by `skillsRows.length` (analyzed jobs), not total raw `jobs`.
2. **Skill alias fragmentation, unmerged salaries, and non-engineering compensation noise**:
   - `web/src/lib/turso.ts:202-231` serves `skill_stats` rows verbatim without re-canonicalizing aliases or merging weighted average salaries, and without filtering non-engineering skills like `Project Management` from `top_compensated_skills`.
   - `web/src/lib/turso.ts:426-454` (`canonicalizeSkill`) lacks the aliases added to `src/storage/schema.py:140-208` in Task 7.6 (`MS SQL Server` / `Microsoft SQL Server` / `MSSQL` -> `SQL Server`, `MySQL`, `NoSQL`, `REST API`, `GraphQL`, `CI/CD`, `C#`, `.NET` / `.NET Core` / `ASP.NET` -> `.NET`, `Spring Boot`, `NestJS`, `Express`, `GitHub Actions`, `Power BI`, `BigQuery`).
   - `web/src/lib/turso.ts:88,142` returns raw `tech_stack` strings from historical Turso rows without stripping version numbers (`Python 3.12`, `PostgreSQL 16`) or baseline noise (`Git`).
3. **Blueprint duplication on `/` and mismatched `/analytics` count**:
   - `web/src/lib/turso.ts:64,71` deduplicates `generated_projects` only by exact `GROUP BY title`, allowing plural/reordered/near-duplicate historical titles (e.g. `Ledgers` vs `Ledger`, 13 PromptPay variants, 9 Telemetry variants) to flood the catalog.
   - `web/src/lib/turso.ts:185` computes `totalBlueprints` via `SELECT COUNT(DISTINCT title) FROM generated_projects`, which diverges from fuzzy-deduplicated catalog length.
   - `web/src/lib/turso.ts:8-12` (`FALLBACK_BLUEPRINT_TITLES`) only lists 3 fallback titles instead of all 6 fallback archetypes added in Task 7.6 (`src/generator/ideation_engine.py`).
4. **Senior/Lead inclusion on `/analytics` and `/api/skill-gap`**:
   - `web/src/lib/turso.ts:252,265,500,503-516` only filters `experience_level != 'Non-Tech'` (and line 503-516 salary query does not filter `experience_level` at all), nor does it filter senior job titles (`Senior`, `Sr.`, `Lead`, `Staff`, `Principal`, `Architect`, `Manager`, `VP`, `Head`, `หัวหน้า`, `ผู้จัดการ`, `อาวุโส`).

## 5. Proposed Changes

### 5.1 New `web/src/lib/market-helpers.ts`

Create a pure, zero-import, erasable-TypeScript module (directly testable in Node v24) exporting:

1. **Seniority & Experience-Level Filtering** (exact parity with `src/extractor/seniority.py`):
   ```ts
   export const EXCLUDE_SENIORITY_EN: readonly string[]
   export const EXCLUDE_SENIORITY_TH: readonly string[]
   export const EXCLUDED_EXPERIENCE_LEVELS: ReadonlySet<string>
   export function isSeniorTitle(title: string | null | undefined): string | null
   export function isExcludedExperienceLevel(level: string | null | undefined): boolean
   ```
   - Same 24 English terms (`senior`, `sr`, `staff`, `principal`, `architect`, `lead`, `tech lead`, `team lead`, `manager`, `project manager`, `engineering manager`, `director`, `head of`, `head`, `chief`, `cto`, `cio`, `vp`, `avp`, `svp`, `supervisor`, `expert`, `mid-senior`, `mid to senior`) matched with ASCII boundary regexes (`(?<![a-z0-9])sr(?:\.|(?![a-z0-9]))` for `sr`, `(?<![a-z0-9])<term>(?![a-z0-9])` for others, so `SRE`, `Headless`, `MVP`, `VPN` are never excluded) and same 5 Thai terms (`ผู้จัดการ`, `หัวหน้า`, `อาวุโส`, `ผู้อำนวยการ`, `ผู้เชี่ยวชาญ`) matched as unanchored substrings.
   - `EXCLUDED_EXPERIENCE_LEVELS = new Set(["non-tech", "senior", "lead"])`.

2. **Skill Canonicalization, Non-Engineering Filter & Tech Stack Cleaning**:
   ```ts
   export function canonicalizeSkill(raw: string): { canonical: string; lower: string }
   export function classifySkillCategory(canonical: string, defaultCategory?: string | null): string
   export function isNonEngineeringSkill(skillName: string): boolean
   export function cleanBlueprintTechStack(rawStack: string | string[]): string[]
   ```
   - `canonicalizeSkill`: exact parity with `src/storage/schema.py:140-208` (version suffix stripping + all aliases including `MS SQL Server`/`Microsoft SQL Server`/`MSSQL`/`SQL Server` -> `SQL Server`, `.NET Core`/`ASP.NET`/`ASP.NET Core` -> `.NET`, `MySQL`, `NoSQL`, `REST API`, `GraphQL`, `CI/CD`, `C#`, `Spring Boot`, `NestJS`, `Express`, `GitHub Actions`, `Power BI`, `BigQuery`, etc.).
   - `isNonEngineeringSkill`: returns `true` for non-engineering / management / soft skills (`project management`, `product management`, `people management`, `team management`, `agile`, `scrum`, `kanban`, `communication`, `leadership`, `problem solving`, `english`, `thai`, `microsoft office`, `ms office`, `excel`, `powerpoint`, `word`, `jira`, `confluence`, `stakeholder management`, `business analysis`, `sales`, `marketing`).
   - `cleanBlueprintTechStack`: parses JSON array or comma-separated string, canonicalizes each token via `canonicalizeSkill`, drops baseline noise tools (`git`, `github`, `gitlab`, `vs code`, `vscode`, `bash`, `postman`, `jira`), and deduplicates case-insensitively while preserving order.

3. **Percentage Math & Weighted Skill-Stats Aggregation**:
   ```ts
   export interface RawSkillStatRow {
     skill: string;
     category?: string | null;
     job_count: number;
     salary_count?: number | null;
     avg_salary_thb?: number | null;
   }
   export function computeSkillPercentage(count: number, denominator: number): number
   export function mergeSkillStatsRows(
     rows: RawSkillStatRow[],
     analyzedJobsCount: number
   ): {
     totalSkillMentions: number;
     languages: Array<{ name: string; count: number; percentage: number }>;
     clouds: Array<{ name: string; count: number; percentage: number }>;
     databases: Array<{ name: string; count: number; percentage: number }>;
     frameworks: Array<{ name: string; count: number; percentage: number }>;
     topCompensatedSkills: Array<{ skill: string; avg_salary: number; sample_count: number }>;
   }
   ```
   - `computeSkillPercentage(count, denominator)`: returns `0` if `count <= 0 || denominator <= 0`; computes `raw = Math.min((count / denominator) * 100, 100)`; if `raw >= 1`, returns `Math.round(raw)`; if `0 < raw < 1`, returns `Math.max(0.1, Math.round(raw * 10) / 10)` so non-zero skills never render as `0%`.
   - `mergeSkillStatsRows`: merges rows sharing the same canonical skill (`jobCount += row.job_count`, weighted salary average `Math.round(weightedSalarySum / salaryCount)`), computes `effectiveDenominator = Math.max(analyzedJobsCount, maxMergedJobCount, 1)` so percentages never exceed 100% even before the next CI `skill_stats` refresh, partitions into top 8 per category (`language`, `cloud`, `database`, `framework`), and builds top 10 `topCompensatedSkills` where `salaryCount >= 5 && avgSalary > 0 && !isNonEngineeringSkill(canonical)`.

4. **Normalized / Fuzzy Blueprint Deduplication**:
   ```ts
   export function normalizeBlueprintTitle(title: string): string
   export function isDuplicateBlueprintTitle(
     candidate: string,
     existingTitles: readonly string[],
     threshold?: number
   ): boolean
   export function dedupeProjects<T extends { id: number; title: string; created_at: string }>(
     projects: T[]
   ): T[]
   ```
   - `normalizeBlueprintTitle`: lowercase, replace non-alphanumeric punctuation/hyphens with spaces, drop filler and generic architecture words (`a`, `an`, `the`, `for`, `with`, `in`, `of`, `and`, `to`, `on`, `system`, `service`, `platform`, `app`, `application`, `thailand`, `thai`, `realtime`, `real`, `time`, `processor`, `engine`, `gateway`, `pipeline`, `handler`, `idempotent`), apply light singularization on English words > 3 chars ending in `s` (not `ss`, e.g. `ledgers` -> `ledger`, `webhooks` -> `webhook`), collapse spaces.
   - `isDuplicateBlueprintTitle`: returns `true` if exact normalized match, OR (when both have >= 2 tokens) token Jaccard similarity `>= 0.6`, OR token overlap coefficient `|A ∩ B| / min(|A|, |B|) >= 0.66` with at least 2 shared tokens (`|A ∩ B| >= 2`, which merges PromptPay variants like `"Idempotent PromptPay Webhook Ledger"` and `"PromptPay Webhook Payment Processor"` while keeping `"Delivery Telemetry Ingestion"` and `"Offline-Tolerant Delivery Dispatch Board"` distinct), OR character bigram Dice coefficient `>= threshold` (default `0.78`).
   - `dedupeProjects`: sorts newest-first (`created_at DESC, id DESC`) and keeps the newest entry per fuzzy-duplicate cluster.

### 5.2 `web/src/lib/turso.ts`

- Import helpers from `./market-helpers` and re-export `canonicalizeSkill` (preserving all existing exports).
- Update `FALLBACK_BLUEPRINT_TITLES` (`turso.ts:8-12`) to include all 6 fallback archetype titles from `src/generator/ideation_engine.py`:
  - `"Idempotent PromptPay Webhook Processor"`
  - `"Delivery Telemetry Ingestion with a Dead-Letter Table"`
  - `"Offline-Tolerant Delivery Dispatch Board"`
  - `"Condo Parcel Locker Notification Portal"`
  - `"Thai SME Invoice Extraction & Validation Queue"`
  - `"Zero-Downtime Env Config & Health Gate Runner"`
- In `getAllProjects()`:
  - Keep the existing provenance-column fallback query, ordered `ORDER BY created_at DESC, id DESC`.
  - Clean `tech_stack` via `JSON.stringify(cleanBlueprintTechStack(String(row.tech_stack ?? "")))` and apply `dedupeProjects(...)` before returning.
- In `getProjectById()`:
  - Clean `tech_stack` via `JSON.stringify(cleanBlueprintTechStack(String(row.tech_stack ?? "")))`.
- In `getMarketAnalytics()`:
  - Replace `SELECT COUNT(*) AS total FROM jobs` and `SELECT COUNT(DISTINCT title) AS total FROM generated_projects` with:
    1. Query analyzed Entry-level / Junior job rows:
       ```sql
       SELECT s.job_id, s.experience_level, j.title
       FROM skills_extracted s
       LEFT JOIN jobs j ON s.job_id = j.id
       WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))
       ```
       Filter out rows where `isExcludedExperienceLevel(row.experience_level)` or `isSeniorTitle(row.title) !== null` to compute `analyzedJobsCount`.
    2. Call `getAllProjects()` so `totalBlueprints = dedupedProjects.length` matches `/` exactly.
    3. Fast path (`skill_stats` non-empty): pass `statsRows` and `analyzedJobsCount` to `mergeSkillStatsRows(statsRows, analyzedJobsCount)`. Return `totalJobs: analyzedJobsCount || maxCount`, merged categories with honest percentages, and filtered `top_compensated_skills`.
    4. Fallback path (`skill_stats` empty): query `skills_extracted s LEFT JOIN jobs j ON s.job_id = j.id` excluding `('non-tech', 'senior', 'lead')`, filter `!isSeniorTitle(j.title)` in TypeScript, canonicalize via `canonicalizeSkill`, compute percentages with `computeSkillPercentage(count, filteredRows.length)`, and exclude `isNonEngineeringSkill` from `top_compensated_skills`.
- In `getSkillGapBaseData()`:
  - Join `skills_extracted s LEFT JOIN jobs j ON s.job_id = j.id` with `WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))` for BOTH the skills query and the salary query (selecting `j.title`, `s.experience_level`).
  - Filter out `isExcludedExperienceLevel` and `isSeniorTitle(j.title)` in TypeScript.
  - Aggregate weighted average salaries per canonical skill (excluding `isNonEngineeringSkill`) so merged aliases share combined `sampleCount` and weighted `avgSalary`.

### 5.3 `web/src/app/analytics/page.tsx`

- Update the `Analyzed Postings` HUD card subtext (`page.tsx:54`) from `"Live Thailand scrapers"` to `"Entry & Junior (0-2 yrs)"` and update the header subtitle (`page.tsx:103-105`) to reflect Entry-level / Junior Thailand software engineering postings (zero em dashes).

### 5.4 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.7 entry under Phase 7 and tick only after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.7 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` verification.

## 6. Hermetic Test Plan

Append 10 new hermetic tests to `tests/test_web_hygiene.py` (preserving all existing 17 tests in `tests/test_web_hygiene.py` untouched; zero network, zero live Turso).

**Class `TestWebMarketHygiene`** (3 source-level tests, always runs):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_turso_ts_uses_market_helpers_and_analyzed_job_denominator` | `web/src/lib/turso.ts` imports `./market-helpers`, calls `mergeSkillStatsRows`, `dedupeProjects`, `cleanBlueprintTechStack`, and `isSeniorTitle`, and does not contain `SELECT COUNT(*) AS total FROM jobs` or `SELECT COUNT(DISTINCT title) AS total FROM generated_projects` | `turso.ts:184-185` runs those exact raw counts and has no `market-helpers` |
| `test_turso_ts_excludes_senior_and_lead_in_sql` | `web/src/lib/turso.ts` contains `'senior'` and `'lead'` inside its `NOT IN` exclusion filter for `skills_extracted` | `turso.ts:252,265,500` only checks `!= 'Non-Tech'` |
| `test_turso_ts_fallback_titles_match_six_python_archetypes` | Every title in `src.generator.ideation_engine.FALLBACK_TITLES` (all 6) appears in `web/src/lib/turso.ts` | `turso.ts:8-12` only lists 3 titles |

**Class `TestMarketHelpersBehavior`** (7 Node v24 behavioral tests executing `web/src/lib/market-helpers.ts` directly via temp `.mts`, asserting the file exists so tests fail cleanly on current code):

| Test | Input | Expected |
|---|---|---|
| `test_compute_skill_percentage_prevents_zero_for_nonzero_mentions` | `(28, 250)`, `(1, 250)`, `(0, 250)`, `(300, 250)` | `11`, `0.4`, `0`, `100` |
| `test_canonicalize_skill_merges_sql_server_dotnet_and_strips_versions` | `Microsoft SQL Server`, `MS SQL Server`, `MSSQL`, `.NET Core`, `ASP.NET`, `Python 3.12`, `PostgreSQL 16`, `RESTful API` | `SQL Server`, `.NET`, `Python`, `PostgreSQL`, `REST API` |
| `test_merge_skill_stats_rows_computes_weighted_salary_and_excludes_non_engineering` | `Microsoft SQL Server` (10, n=4, 50k) + `SQL Server` (15, n=6, 60k) + `Docker` (28, n=9, 55k) + `Project Management` (20, n=8, 95k) with `analyzedJobsCount=100` | Merged `SQL Server` (`count=25, percentage=25, sample_count=10, avg_salary=56000`), `Docker` (`percentage=28`), `Project Management` absent from `topCompensatedSkills` |
| `test_clean_blueprint_tech_stack_strips_versions_git_and_deduplicates` | `'["Python 3.12", "PostgreSQL 16", "Git", "MS SQL Server", "Microsoft SQL Server", "Docker"]'` | `["Python", "PostgreSQL", "SQL Server", "Docker"]` |
| `test_dedupe_projects_collapses_plural_and_reordered_variants_keeping_latest` | Older `"Idempotent PromptPay Webhook Ledgers"` + newer `"Idempotent PromptPay Webhook Ledger"` + older `"PromptPay Webhook Payment Processor"` + `"Thai Clinic Appointment Queue"` | Keeps 2 items: newest PromptPay Ledger + Thai Clinic Appointment Queue |
| `test_is_senior_title_excludes_english_and_thai_senior_terms_safely` | Senior/Thai titles vs `SRE Engineer`, `Headless CMS Developer`, `MVP Developer`, `VPN Engineer`, `Junior Python Developer` | Senior/Thai return matched string; boundary-safe junior/SRE/Headless/MVP/VPN return `null` |
| `test_is_excluded_experience_level_matches_python_contract` | `"Senior"`, `"Lead"`, `"Non-Tech"` vs `"Entry"`, `"Junior"`, `"Mid"`, `"Unknown"`, `null`, `""` | `true` for excluded set, `false` for all others |

**Proof of failure**: Add the 10 new tests to `tests/test_web_hygiene.py` first (before editing `web/`), run `uv run python -m unittest tests.test_web_hygiene -v`, and paste the failing output into `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **257 tests** (247 baseline + 10 new), all pass (`OK`), with zero Node v24 tests skipped.

2. **Web lint & build** (confirm only `web/.env.example` exists in `web/` so build cannot reach Turso):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\web"
Get-ChildItem -Force -Filter ".env*" | Select-Object Name
npm run lint
npm run build
cd ..
```
Expected: `npm run lint` exits `0` (0 errors, 0 warnings) and `npm run build` exits `0` on the first run.

3. **Scope & em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='web/src/lib/market-helpers.ts web/src/lib/turso.ts web/src/app/analytics/page.tsx tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.7-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.6 files (preserved intact) + Task 7.7 target paths + bookkeeping/spec files appear.
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.7)

- Visual redesign of `AnalyticsCharts.tsx`, `BlueprintCatalog.tsx`, or `SkillGapMatcher.tsx` (existing components already consume `MarketAnalytics`, `GeneratedProject[]`, and `SkillGapResponse` cleanly).
- Production Turso historical data deletion or manual CI re-run (handled by user after deployment).

## Needs the User (after Build & Review)

1. Review and approve `git commit` and `git push` covering Task 7.6 and Task 7.7 once Task 7.7 reaches `APPROVED` (this will trigger Vercel deployment of the fixed dashboard).
2. Verify GitHub Actions secret `SEARCH_KEYWORDS` (clear or update if still pinned to 2 keywords) so the next daily CI run refreshes `skill_stats` with Entry-level / Junior data and triggers `/api/revalidate`.
