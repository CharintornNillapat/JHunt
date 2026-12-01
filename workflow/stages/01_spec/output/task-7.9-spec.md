# Task 7.9 Spec: Full Redesign of `/analytics` (Job-Seeker UX, Unified Explorer, Role Filters & Data Hygiene)

## 1. Metadata & References

- **Task ID**: 7.9
- **Date**: 2026-12-01
- **Baseline**: Commit `1a74cfc` (`main...origin/main`, clean working tree). Baseline hermetic test suite: 269 tests passing (`uv run python -m unittest discover tests`).
- **Target paths for Task 7.9 (complete allowed list for Stage 02/03 scope check)**:
  - **New**:
    - `web/src/components/AnalyticsWorkspace.tsx`
  - **Edit**:
    - `web/src/lib/market-helpers.ts`
    - `web/src/lib/turso.ts`
    - `web/src/app/analytics/page.tsx`
    - `web/src/components/SkillGapMatcher.tsx`
    - `web/src/components/AnalyticsCharts.tsx`
    - `web/src/components/AnalyticsSkeleton.tsx`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.9 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-ui`, `emil-design-eng`, `impeccable`.

## 2. Goal

Redesign `/analytics` into a plain-English, job-seeker-focused workspace with a single consistent Entry/Junior job denominator, top-level interactive stack benchmarking linked to a unified role-filterable Market Demand Explorer, cleaner skill categorization free of generic noise, and consolidated THB min-max/average compensation benchmarks.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.9 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Zero new npm or Python dependencies. Do NOT modify `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `src/`, `.github/workflows/`, or `AGENTS.md`. Do NOT alter any database schema in Turso or SQLite.
- **Plain, Job-Seeker-Friendly English Copy**:
  - Match the rest of the JHunt web dashboard (clear, practical English for Entry-level and Junior 0-2 yr engineers in Thailand).
  - Remove all internal/debug jargon: `CONTINUOUS INGESTION METRICS`, `Market Intelligence & Tech Cluster Index`, `Skill Clusters Extracted`, `Normalized competencies`, `Dominant Cloud Tier`, `TALENT BENCHMARK & ROI ENGINE`, `Live LibSQL Telemetry`, `Deduplication: True`, `Dataset: 259 Thailand Tech Jobs`, `Viewing ... telemetry`.
- **Frontend Design Standards (`emil-design-eng`, `impeccable`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`)**:
  - Preserve the existing Obsidian dark palette (`#08080a` canvas, `#121318` / `white/[0.03]` cards, cyan/sky/emerald accents, `SpotlightCard` surface).
  - Use `font-mono tabular-nums` for all numeric metrics, percentages, sample counts `(n=XX)`, and THB salary figures so columns align cleanly.
  - Ensure all interactive buttons, tabs, role pills, preset chips, and `+ Add` / `In Stack` controls have accessible focus rings (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400`), clear `aria-pressed` / `role="tab"` semantics, and minimum `44px` touch target height on mobile (`min-h-[44px]` or adequate vertical padding).
  - Respect `prefers-reduced-motion` (`motion-reduce:transition-none`, `motion-reduce:animate-none`).
  - Zero horizontal overflow (`overflow-x-hidden` safe layout; no wide fixed SVG charts).
  - Remove Recharts (`BarChart`, `PieChart`, `ResponsiveContainer`) from `/analytics` components in favor of crisp semantic HTML/CSS proportional bars and tables (faster load, zero clipped SVG axes on mobile, full screen-reader accessibility, no `package.json` edit required).
- **Web Module Rules**:
  - Read `web/AGENTS.md` before editing `web/`.
  - Keep `web/src/lib/market-helpers.ts` strictly pure, zero-import, erasable TypeScript so `tests/test_web_hygiene.py` executes it directly in Node v24.
- **Repository Invariants**:
  - Parameterized SQL only (never interpolate user input or secrets).
  - Preserve `NOT IN ('non-tech', 'senior', 'lead')` SQL filters on `skills_extracted` queries (required by existing `TestWebMarketHygiene` tests) plus `isExcludedExperienceLevel` and `isSeniorTitle` checks in TypeScript.
  - Preserve `export const revalidate = 3600;` on `web/src/app/analytics/page.tsx`, `clearSkillGapCache()`, and `n >= 5` THB salary sample floor (`currency = 'THB'`).
  - Keep `mergeSkillStatsRows` imported and used as fallback in `web/src/lib/turso.ts` so existing Task 7.7 contracts remain intact.
  - Never log `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, or any secret.
  - Tests: 100% hermetic, zero network calls, zero live Turso access, `pathlib.Path` + `encoding="utf-8"`.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **Contradictory job counts across `/analytics` (`803` vs `578` vs `259`)**:
   - `web/src/components/SkillGapMatcher.tsx:510` hardcodes `<span>Dataset: 259 Thailand Tech Jobs</span>` alongside internal debug text `Deduplication: True` (`line 509`), ignoring `data.totalTechJobs`.
   - `web/src/lib/turso.ts:288-304` (`getMarketAnalytics`) counts all `skills_extracted` rows matching Entry/Junior filters (`803`), including rows with zero usable extracted skills, whereas `web/src/lib/turso.ts:580-624` (`getSkillGapBaseData`) counts only jobs where `jobSkillSet.size > 0` (`578`), causing KPI cards and Check Your Stack to disagree on the denominator.
2. **Internal jargon and low-value KPI cards**:
   - `web/src/app/analytics/page.tsx:59-70,92,95-106` displays `CONTINUOUS INGESTION METRICS`, `Market Intelligence & Tech Cluster Index`, `Skill Clusters Extracted / Normalized competencies`, and `Dominant Cloud Tier: Docker (3%)` (a very low share that does not help job seekers).
   - `web/src/app/analytics/page.tsx:73-78` shows `Generated Blueprints` as a non-clickable card with no link to `/`.
3. **Interactive `SkillGapMatcher` buried at the bottom with confusing defaults and `0%` blueprint bug**:
   - `web/src/app/analytics/page.tsx:140-143` renders `<SkillGapMatcher>` below `<AnalyticsCharts>`, forcing users to scroll past 4 dense chart panels before interacting.
   - `web/src/app/analytics/page.tsx:39` and `web/src/components/SkillGapMatcher.tsx:130` pre-select `["Python", "FastAPI"]` (`13% Niche`) before the user has entered anything, creating a misleading first impression.
   - `web/src/lib/turso.ts:752-790` (`calculateSkillGap`) slices top 3 blueprints even when `matchPercentage === 0`, causing `Aligned Architecture Portfolio Specs` to display `0% Stack Match` cards when a user selects a single skill like `SQL`.
   - `web/src/components/SkillGapMatcher.tsx:671` renders missing blueprint skills as static non-clickable badges; `SkillGapMatcher` and `AnalyticsCharts` share no state so users cannot click a skill in Market Demand to add it to their stack.
4. **Redundant, inconsistent, and disconnected charts in `AnalyticsCharts.tsx`**:
   - `web/src/components/AnalyticsCharts.tsx:257-277` renders `Cloud & Containerization Share` as a Recharts `PieChart` / donut even though multi-skill job postings do not sum to 100%.
   - `web/src/components/AnalyticsCharts.tsx:331-405` renders `top_compensated_skills` twice (both a horizontal bar chart and a full 10-row table stacked vertically) without min-max salary range.
   - `web/src/components/AnalyticsCharts.tsx:221-244,436,468` shows raw `count` on `Languages` (hiding `%` until hover) while `Databases` and `Frameworks` show only `%` (hiding `n=`).
   - `web/src/components/AnalyticsCharts.tsx:684-720` places `Export CSV` / `Export JSON` prominently next to category tabs; there is no role filter (`Backend`, `Frontend`, `Full-Stack`, `Data`, `AI/ML`, `DevOps`) and `skills_extracted.tools` is omitted from the charts.
5. **Skill categorization & generic noise leaks (`web/src/lib/market-helpers.ts`)**:
   - `web/src/lib/market-helpers.ts:132-146,225-232` canonicalizes `.NET` but omits `.net` from `KNOWN_FWS`, allowing `.NET` to remain categorized as `language` (when `skill_stats` tags it `language`) or `other`.
   - `Data Analysis` and `Data Analytics` are not merged into a single canonical name, and `Data Analysis` / `Data Analytics` can appear inside `Languages` when upstream rows tag them as `language`.
   - Overly generic terms (`Cloud`, `IT Infrastructure`, `NoSQL`) are not filtered out of specific technical skill rankings.

## 5. Proposed Changes

### 5.1 `web/src/lib/market-helpers.ts`

Extend the pure erasable-TypeScript helper module (zero imports, Node v24 runnable) while preserving all existing exports and backwards compatibility:

1. **Skill Canonicalization, Category Correction & Generic Noise Filter**:
   - Update `KNOWN_FWS` to include `".net"`, `"angular"`, `"laravel"`, `"flask"`, `"svelte"`, `"nuxt"`, `"graphql"` (or put `"graphql"` in `KNOWN_TOOLS`). Ensure `".net"` is classified as `"framework"` and NEVER `"language"`.
   - Add `KNOWN_TOOLS: ReadonlySet<string>` containing: `"rest api"`, `"graphql"`, `"ci/cd"`, `"github actions"`, `"power bi"`, `"tableau"`, `"data analytics"`, `"dbt"`, `"airflow"`, `"apache airflow"`, `"spark"`, `"apache spark"`, `"pandas"`, `"excel"`, `"git"`, `"linux"`, `"jenkins"`, `"prometheus"`, `"grafana"`, `"ansible"`, `"helm"`.
   - Add `GENERIC_NOISE_SKILLS: ReadonlySet<string>` containing overly broad non-specific labels: `"cloud"`, `"cloud computing"`, `"it infrastructure"`, `"infrastructure"`, `"nosql"`, `"no sql"`, `"database"`, `"databases"`, `"software development"`, `"software engineering"`, `"programming"`, `"web development"`, `"backend"`, `"frontend"`, `"fullstack"`, `"full stack"`, `"data"`, `"ai"`, `"it"`, `"tech"`, `"technology"`.
   - Export `isGenericNoiseSkill(skillName: string): boolean`: checks raw lowercase and canonical lowercase against `GENERIC_NOISE_SKILLS`.
   - Update `canonicalizeSkill(raw: string)`:
     - Merge `"data analysis"`, `"data analytics"`, `"data-analysis"`, `"data-analytics"` -> `"Data Analytics"`.
     - Keep all existing canonical mappings intact.
   - Update `classifySkillCategory(canonical: string, defaultCategory?: string | null): string`:
     - Check `KNOWN_LANGUAGES` -> `"language"`, `KNOWN_CLOUDS` -> `"cloud"`, `KNOWN_DBS` -> `"database"`, `KNOWN_FWS` -> `"framework"`, `KNOWN_TOOLS` -> `"tool"`.
     - Guard against non-language leakage: if `defaultCategory === "language"` and `!KNOWN_LANGUAGES.has(lower)`, fall back to `"other"` instead of `"language"` so non-programming skills (`Data Analytics`, `.NET`, etc.) never pollute the `Languages` tab.
     - Otherwise preserve `"cloud"`, `"database"`, `"framework"`, `"tool"` from `defaultCategory`, defaulting to `"other"`.

2. **Role Classification Helper (parity with `src/analyzer/role_classifier.py`)**:
   ```ts
   export type MarketRole =
     | "Backend"
     | "Frontend"
     | "Full-Stack"
     | "Data"
     | "AI/ML"
     | "DevOps"
     | "Other";

   export const MARKET_ROLES: readonly MarketRole[] = [
     "Backend",
     "Frontend",
     "Full-Stack",
     "Data",
     "AI/ML",
     "DevOps",
   ];

   export function classifyJobRole(
     title: string | null | undefined,
     skills?: readonly string[]
   ): MarketRole
   ```
   - Step 1: Match Thai substrings (`ฟูลสแต็ก`, `วิศวกรข้อมูล`/`นักวิเคราะห์ข้อมูล`/`นักวิทยาศาสตร์ข้อมูล`, `ปัญญาประดิษฐ์`/`วิศวกร ai`/`วิศวกรเอไอ`, `วิศวกรคลาวด์`/`วิศวกรระบบ`, `ฟรอนต์เอนด์`, `แบ็กเอนด์`).
   - Step 2: Match English word-boundary patterns matching `src/analyzer/role_classifier.py:55-90` (`full-stack`, `data engineer/analyst/scientist/bi/etl`, `ai/ml/machine learning/deep learning/computer vision/nlp/llm`, `devops/sre/cloud/platform/infrastructure/sysadmin`, `front-end/react/vue/angular developer`, `back-end/server-side/api/python/java/go/.net/c#/node/php developer`).
   - Step 3: If title is generic and `skills` is provided, inspect canonicalized lowercase skill signatures (`FRONTEND_SIGNATURES`, `BACKEND_SIGNATURES`, `DATA_SIGNATURES`, `AI_SIGNATURES`, `DEVOPS_SIGNATURES`) in the same precedence order as `role_classifier.py:148-169`.
   - Step 4: Generic dev titles (`software engineer`, `software developer`, `developer`, `programmer`, `โปรแกรมเมอร์`, `นักพัฒนาซอฟต์แวร์`) default to `"Backend"`; everything else returns `"Other"`.

3. **Unified Market Aggregation Helper (Consistent Denominator, Role Breakdown, Tools, Min-Max Salary)**:
   ```ts
   export interface RawJobMarketRow {
     job_id: string;
     title?: string | null;
     experience_level?: string | null;
     min_salary?: number | null;
     max_salary?: number | null;
     currency?: string | null;
     skills: readonly string[];
   }

   export interface SkillMetricItem {
     name: string;
     count: number;
     percentage: number;
     category?: string;
   }

   export interface MergedCompensatedSkill {
     skill: string;
     avg_salary: number;
     min_salary?: number;
     max_salary?: number;
     sample_count: number;
   }

   export interface RoleSkillMetrics {
     jobCount: number;
     all: SkillMetricItem[];
     languages: SkillMetricItem[];
     frameworks: SkillMetricItem[];
     databases: SkillMetricItem[];
     cloudAndTools: SkillMetricItem[];
   }

   export interface RoleBreakdownItem {
     role: MarketRole;
     count: number;
     percentage: number;
   }

   export interface AggregatedMarketData {
     analyzedPostingsCount: number;
     jobsWithSkillsCount: number;
     totalSkillMentions: number;
     topSkill: SkillMetricItem | null;
     overallAvgSalary: number | null;
     overallSalarySampleCount: number;
     roleBreakdown: RoleBreakdownItem[];
     skillsByRole: Record<string, RoleSkillMetrics>;
     languages: SkillMetricItem[];
     clouds: SkillMetricItem[];
     databases: SkillMetricItem[];
     frameworks: SkillMetricItem[];
     cloudAndTools: SkillMetricItem[];
     topCompensatedSkills: MergedCompensatedSkill[];
   }

   export function aggregateMarketRows(
     rows: readonly RawJobMarketRow[]
   ): AggregatedMarketData
   ```
   - Filters out rows where `isExcludedExperienceLevel(row.experience_level)` or `isSeniorTitle(row.title) !== null`.
   - Deduplicates by `job_id` so one job posting is never double-counted.
   - `analyzedPostingsCount` = total filtered unique Entry/Junior postings.
   - For each posting, canonicalizes `row.skills`, drops empty tokens, `isNonEngineeringSkill(canonical)`, and `isGenericNoiseSkill(canonical)`.
   - Only postings with `>= 1` cleaned engineering skill are included in `jobsWithSkillsCount` (which becomes the single consistent denominator for all overall percentages and matches `SkillGapResponse.totalTechJobs`).
   - Classifies each posting with `classifyJobRole(row.title, cleanedCanonicals)`.
   - Populates `skillsByRole["All"]` (denominator = `jobsWithSkillsCount`) and `skillsByRole[role]` for each role in `MARKET_ROLES` (denominator = that role's `jobCount`), each returning top 12 for `all` and top 10 per category (`languages`, `frameworks`, `databases`, `cloudAndTools` where `cloudAndTools` combines `category === "cloud" || category === "tool"`).
   - Computes `overallAvgSalary` and `overallSalarySampleCount` across unique postings with `currency === "THB"` and positive `min_salary` and `max_salary` (midpoint `(min + max) / 2`, exposed only if `overallSalarySampleCount >= 5`).
   - Computes `topCompensatedSkills` (top 10, `sample_count >= 5`, `currency === "THB"`): for each canonical skill, records `avg_salary = Math.round(sumMid / n)`, `min_salary = Math.round(Math.min(...mins))`, `max_salary = Math.round(Math.max(...maxs))`, and `sample_count = n`.
   - Also update `mergeSkillStatsRows` (used as fallback) to skip `isGenericNoiseSkill(canonical)` and `isNonEngineeringSkill(canonical)` from skill lists so fallback behavior matches the same hygiene rules, and return `cloudAndTools` alongside `clouds`.

### 5.2 `web/src/lib/turso.ts`

1. **Extend `MarketAnalytics` & `CompensatedSkillItem` interfaces** (preserving all existing fields so nothing breaks):
   - Add optional `min_salary?: number` and `max_salary?: number` to `CompensatedSkillItem`.
   - Add to `MarketAnalytics`:
     - `analyzedPostingsCount: number` (total Entry/Junior postings scanned, for transparent footnote when > `totalJobs`)
     - `topSkill: MarketMetricItem | null`
     - `overallAvgSalary: number | null`
     - `overallSalarySampleCount: number`
     - `cloudAndTools: MarketMetricItem[]`
     - `roleBreakdown: RoleBreakdownItem[]`
     - `skillsByRole: Record<string, RoleSkillMetrics>`
2. **Unify denominator in `getMarketAnalytics()`**:
   - Primary path: query `skills_extracted s LEFT JOIN jobs j ON s.job_id = j.id` selecting `s.job_id, s.skill_name, s.skill, s.must_have_skills, s.nice_to_have_skills, s.frameworks, s.databases, s.cloud_infra, s.tools, s.experience_level, j.title AS job_title, j.min_salary, j.max_salary, j.currency` with `WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))` alongside `getAllProjects()`.
   - Build `RawJobMarketRow[]` (merging tokens per `job_id`) and run `aggregateMarketRows(rows)`.
   - Set `totalJobs: aggregated.jobsWithSkillsCount` so KPI `Analyzed Junior Jobs`, Market Demand Explorer, and `SkillGapResponse.totalTechJobs` all use the exact same number.
   - Keep `skill_stats` + `mergeSkillStatsRows` as an automatic fallback if the primary `skills_extracted` query fails or returns 0 rows (preserving Task 7.7 resilience and `TestWebMarketHygiene` invariants).
3. **Align `getSkillGapBaseData()` & `calculateSkillGap()`**:
   - In `getSkillGapBaseData()`, apply the exact same filter (`!isNonEngineeringSkill(canonical) && !isGenericNoiseSkill(canonical)`) when populating `jobSkillsMap` so `jobSkillsMap.size === analytics.totalJobs` identically!
   - In `calculateSkillGap(userSkills)`:
     - When `userLowerSet.size === 0`, return `matchedJobsCount: 0`, `coverageRate: 0`, `recommendedSkills` sorted by overall unlock count (top 6), and `relevantBlueprints: []` (clean guided initial state).
     - When `userLowerSet.size > 0`, filter `scoredBlueprints` to `b.matchPercentage > 0` before `.slice(0, 3)` so `0% Stack Match` cards are NEVER returned as matched blueprints!
     - Also filter `popularSuggestions` through `!isNonEngineeringSkill` and `!isGenericNoiseSkill`.

### 5.3 `web/src/app/analytics/page.tsx`

- Keep `export const revalidate = 3600;`.
- Update `metadata` title/description to plain job-seeker English:
  - `title: "Thailand Tech Market Analytics"`
  - `description: "In-demand programming languages, frameworks, tools, stack benchmarking, and disclosed THB salary ranges for entry-level and junior software engineers in Thailand."`
- Call `calculateSkillGap([])` instead of `calculateSkillGap(["Python", "FastAPI"])` so the initial page opens in a clean guided state (no confusing `13% Niche` default).
- **Section 1: Compact Plain-English Header + 4 Useful KPI Cards**:
  - Badge: `Thailand Entry & Junior Tech Market` (remove `CONTINUOUS INGESTION METRICS`).
  - H1: `Thailand Tech Market` + gradient `Analytics` (remove `Market Intelligence & Tech Cluster Index`).
  - Subtitle: `Explore the most requested skills for entry-level and junior (0-2 yrs) engineering roles in Thailand, benchmark your own stack, and check disclosed THB monthly salaries.`
  - 4 KPI Cards (2x2 on mobile, 4x1 on desktop):
    1. `Analyzed Junior Jobs`: `analytics.totalJobs.toLocaleString()`, subtext: `Entry & Junior (0-2 yrs) with skills` (if `analytics.analyzedPostingsCount > analytics.totalJobs`, show subtle clarity like `from ${analytics.analyzedPostingsCount.toLocaleString()} postings scanned`).
    2. `#1 Most Requested Skill`: `analytics.topSkill?.name ?? analytics.languages[0]?.name ?? "None yet"`, subtext: `${top.percentage}% of jobs (n=${top.count.toLocaleString()})` (replaces `Dominant Cloud Tier: Docker (3%)`).
    3. `Junior Avg Salary`: if `analytics.overallAvgSalary && analytics.overallSalarySampleCount >= 5`, show `฿${analytics.overallAvgSalary.toLocaleString()}/mo` with subtext `Disclosed THB postings (n=${analytics.overallSalarySampleCount})`; otherwise show `N/A` with subtext `Needs 5+ disclosed THB postings`.
    4. `Portfolio Blueprints`: wrap in Next.js `<Link href="/">` with `analytics.totalBlueprints.toLocaleString()` and subtext `Browse project specs ->` (clickable card with hover border transition and focus ring).
- Render `<AnalyticsWorkspace analytics={analytics} initialSkillGap={initialSkillGap} />` as the unified client workspace below the KPI cards.

### 5.4 New `web/src/components/AnalyticsWorkspace.tsx`

- `"use client"` coordinator component that owns shared `selectedSkills: string[]` state (initialized to `[]`) and exposes:
  - `addSkill(skill: string)`: adds canonicalized skill if not already present (case-insensitive) up to 30 skills.
  - `removeSkill(skill: string)`: removes skill case-insensitively.
  - `toggleSkill(skill: string)`: adds or removes skill (used by Market Demand Explorer rows).
  - `setStack(skills: string[])`: replaces stack (used by 1-click Role Presets and Clear).
- Renders the remaining sections in priority order:
  1. **Section 2**: `<SkillGapMatcher ... />` ("Check Your Stack") at the top right below KPI cards.
  2. **Section 3 & Section 4**: `<AnalyticsCharts ... />` ("Market Demand Explorer" + "Entry/Junior Compensation Benchmarks") passing `selectedSkills` and `onToggleSkill={toggleSkill}` so clicking `+ Add` / `In Stack` on any skill row updates `Check Your Stack` immediately.

### 5.5 `web/src/components/SkillGapMatcher.tsx`

- Accept controlled props from `AnalyticsWorkspace`:
  - `initialData: SkillGapResponse`
  - `selectedSkills: string[]`
  - `onAddSkill: (skill: string) => void`
  - `onRemoveSkill: (skill: string) => void`
  - `onSetSkills: (skills: string[]) => void`
- **Plain-English Copy & Header**:
  - Replace `TALENT BENCHMARK & ROI ENGINE`, `Skill Gap Matcher & Career ROI`, `Live LibSQL Telemetry`, `Market Coverage Index`, `Deduplication: True`, and hardcoded `Dataset: 259 Thailand Tech Jobs`.
  - Use clear headings: `Check Your Stack`, subtitle `Add skills you know or pick a starter role to see how many Thailand junior jobs you qualify for and what to learn next.`
  - Footer provenance line uses real dynamic data only: `Based on ${data.totalTechJobs.toLocaleString()} analyzed Entry & Junior Thailand tech jobs`.
- **Guided Empty State & Junior-Relevant Presets**:
  - Update `STACK_PRESETS` to 4 practical Entry/Junior starter roles:
    1. `Backend Junior` (`["Python", "SQL", "Docker", "REST API"]`)
    2. `Frontend Junior` (`["TypeScript", "React", "Next.js", "Tailwind CSS"]`)
    3. `Full-Stack JS/TS` (`["TypeScript", "React", "Node.js", "PostgreSQL"]`)
    4. `Data & Analytics` (`["Python", "SQL", "Power BI", "Data Analytics"]`)
  - When `selectedSkills.length === 0`, show a clean guided prompt ("Pick a starter role above or add your skills to calculate your job match") with clickable popular skill chips instead of misleading `13% Niche` metrics.
- **Interactive Missing Skills & Zero-Match Blueprint Handling**:
  - Make every missing skill badge inside matched Blueprint cards a clickable `<button type="button">` (`+ {skill}`) that calls `onAddSkill(skill)` to immediately simulate adding it to the user's stack (`min-h-[32px]` / accessible hover & focus state).
  - Rename `Aligned Architecture Portfolio Specs` -> `Matching Portfolio Blueprints`.
  - When `selectedSkills.length > 0` and `data.relevantBlueprints.length === 0`, display a clear plain-English empty state ("No blueprints directly match this exact stack yet. Try adding a core language or framework above, or browse all blueprints.") with a `<Link href="/">Browse all blueprints</Link>` button. Never render a `0% Stack Match` card.
- Keep existing debounced `/api/skill-gap` fetch (skip initial mount fetch when `selectedSkills` matches `initialData.userSkills`) and abort controller cleanup.

### 5.6 `web/src/components/AnalyticsCharts.tsx`

- Accept props:
  - `analytics: MarketAnalytics`
  - `selectedSkills: string[]`
  - `onToggleSkill: (skill: string) => void`
- Remove all Recharts imports (`BarChart`, `PieChart`, `ResponsiveContainer`, etc.) and remove the misleading Cloud Pie/Donut chart completely.
- **Section 3: Unified `Market Demand Explorer` (Single Card)**:
  - **Header**: Title `Market Demand Explorer`, subtitle showing active denominator (`Showing top skills across ${activeRoleMetrics.jobCount.toLocaleString()} ${roleLabel} jobs`).
  - **Category Tabs** (WAI-ARIA `role="tablist"` / `role="tab"`): `All`, `Languages`, `Frameworks`, `Databases`, `Cloud & Tools`.
  - **Role Filter Pills** (`aria-pressed`): `All Roles` + each role in `analytics.roleBreakdown` that has `count > 0` (`Backend`, `Frontend`, `Full-Stack`, `Data`, `AI/ML`, `DevOps`), displaying role job count `(XX)`.
  - **Ranked Horizontal Skill Rows**:
    - Each row shows: rank index, skill name, proportional horizontal bar (scaled to max percentage in the current view or 100%), **both** `${item.percentage}%` and `(n=${item.count.toLocaleString()})` in `font-mono tabular-nums`, and a right-aligned tactile button (`+ Add` or `In Stack` with checkmark) calling `onToggleSkill(item.name)` with `min-h-[44px]` on mobile.
    - Clean empty state when a specific role + category combination has 0 skills.
  - **Subtle Footer Actions**: Move `Export CSV` and `Export JSON` to understated secondary buttons in the card footer (keeping existing CSV/JSON download functionality intact, using the active role/category data and zero `U+2014`).
- **Section 4: Unified `Entry/Junior Compensation Benchmarks` (Single Table with Inline Bars)**:
  - Consolidate the previously duplicated bar chart + table into ONE clean scannable table/list.
  - Columns / row layout (responsive stack on narrow mobile, clean table on `sm+`):
    - `Skill` (with optional `+ Add` / `In Stack` toggle or plain label)
    - `Avg Monthly (THB)` with inline proportional bar (relative to top avg salary) in `font-mono tabular-nums`
    - `Observed Range` (`฿min - ฿max`, rendered when `min_salary` and `max_salary` are present, else `N/A`)
    - `Sample Size` badge `n=${item.sample_count}` with a subtle amber/zinc `Small sample` indicator when `item.sample_count < 10`
  - Header/footer disclaimer: `Disclosed THB monthly salaries for Entry & Junior postings only. Skills require at least 5 disclosed postings (n >= 5) to appear.`
  - Clear empty state if `top_compensated_skills.length === 0`.

### 5.7 `web/src/components/AnalyticsSkeleton.tsx`

- Update `AnalyticsSkeleton` and `SkillGapSkeleton` to mirror the redesigned layout:
  - `SkillGapSkeleton`: compact Section 2 "Check Your Stack" workbench placeholder (header, preset pills, input bar, guided panel).
  - `AnalyticsSkeleton`: Section 3 single unified Market Demand Explorer card (category tabs, role filter pills, 8 horizontal bar rows) + Section 4 single Compensation Benchmarks table (6 rows).
  - Use `motion-reduce:animate-none` alongside `animate-pulse` and zero em dashes.

### 5.8 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.9 entry under Phase 7 and tick `[x]` only after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.9 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` verification.

## 6. Hermetic Test Plan

Append 11 new hermetic tests to `tests/test_web_hygiene.py` (preserving all existing 27 tests in `tests/test_web_hygiene.py` untouched; zero network, zero live Turso).

**Class `TestAnalyticsRedesignHygiene`** (5 source-level tests):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_analytics_removes_hardcoded_259_and_internal_jargon` | `page.tsx`, `SkillGapMatcher.tsx`, and `AnalyticsCharts.tsx` do not contain `"259 Thailand Tech Jobs"`, `"CONTINUOUS INGESTION METRICS"`, `"Tech Cluster Index"`, `"Live LibSQL Telemetry"`, `"Deduplication: True"`, or `"Dominant Cloud Tier"` | All 6 strings currently exist in `page.tsx` and `SkillGapMatcher.tsx` |
| `test_analytics_page_uses_workspace_and_empty_initial_stack` | `page.tsx` imports `AnalyticsWorkspace`, calls `calculateSkillGap([])` (not `["Python", "FastAPI"]`), and links Blueprints KPI card to `"/"` | `page.tsx:39` calls `calculateSkillGap(["Python", "FastAPI"])` and has no `AnalyticsWorkspace` |
| `test_analytics_charts_removes_pie_chart_and_supports_role_and_stack_sync` | `AnalyticsCharts.tsx` has no `PieChart` or `recharts` import, supports `Cloud & Tools` and role filter, and accepts `onToggleSkill` | `AnalyticsCharts.tsx` imports `PieChart` from `recharts` and has no role filter or `onToggleSkill` |
| `test_skill_gap_excludes_zero_percent_blueprint_matches` | `turso.ts` filters `matchPercentage > 0` before slicing `relevantBlueprints`, and `SkillGapMatcher.tsx` makes missing skills interactive buttons (`onAddSkill`) | `turso.ts:790` slices without `matchPercentage > 0` filter and `SkillGapMatcher.tsx:671` renders static spans |
| `test_analytics_workspace_renders_skill_gap_before_demand_explorer` | `AnalyticsWorkspace.tsx` exists and renders `SkillGapMatcher` before `AnalyticsCharts` | `AnalyticsWorkspace.tsx` does not exist yet |

**Class `TestMarketHelpersRedesignBehavior`** (6 Node v24 behavioral tests executing `web/src/lib/market-helpers.ts` directly):

| Test | Input | Expected |
|---|---|---|
| `test_canonicalize_skill_merges_data_analytics_and_classifies_dotnet_as_framework` | `canonicalizeSkill("Data Analysis")`, `canonicalizeSkill("Data Analytics")`, `classifySkillCategory(".NET", "language")`, `classifySkillCategory("Data Analytics", "language")` | Both canonicalize to `"Data Analytics"`; `.NET` classifies as `"framework"`; `Data Analytics` classifies as `"tool"` (never `"language"`) |
| `test_is_generic_noise_skill_filters_cloud_it_infrastructure_and_nosql` | `["Cloud", "IT Infrastructure", "NoSQL", "Docker", "PostgreSQL", "Python"]` | `true` for first 3 noise terms; `false` for `Docker`, `PostgreSQL`, `Python` |
| `test_classify_job_role_handles_english_and_thai_titles_and_skill_fallback` | `"Junior Backend Engineer"`, `"นักพัฒนาฟรอนต์เอนด์"`, `"Full-Stack Developer"`, `"Data Analyst"`, `"AI Engineer"`, `"DevOps Engineer"`, generic `"Software Engineer"` with `["React", "Node.js"]` | `"Backend"`, `"Frontend"`, `"Full-Stack"`, `"Data"`, `"AI/ML"`, `"DevOps"`, `"Full-Stack"` |
| `test_aggregate_market_rows_produces_consistent_denominator_role_filters_and_tools` | 4 rows: 1 Senior (excluded), 1 Entry with only noise `["Cloud"]` (counted in `analyzedPostingsCount` but not `jobsWithSkillsCount`), 1 Junior Backend (`Python`, `Docker`, `REST API`), 1 Junior Frontend (`TypeScript`, `React`, `GitHub Actions`) | `analyzedPostingsCount=3`, `jobsWithSkillsCount=2`, `skillsByRole["All"].jobCount=2`, `skillsByRole["Backend"].jobCount=1`, `REST API` and `GitHub Actions` appear in `cloudAndTools`, `Cloud` absent |
| `test_aggregate_market_rows_computes_salary_min_max_avg_with_sample_floor` | 5 THB Junior jobs with `Python` (`min_salary` 30k..50k, `max_salary` 40k..60k) + 2 THB jobs with `Go` + 1 USD job with `Python` | `Python` appears in `topCompensatedSkills` with `sample_count=5`, `min_salary=30000`, `max_salary=60000`, `avg_salary=45000`; `Go` excluded (`n < 5`); USD job excluded |
| `test_merge_skill_stats_rows_filters_generic_noise_and_moves_dotnet_out_of_languages` | `skill_stats` rows for `Cloud`, `IT Infrastructure`, `NoSQL`, `.NET` (tagged `language`), `Data Analysis` (tagged `language`), `Python` (tagged `language`) | `languages` contains only `Python`; `frameworks` contains `.NET`; `Cloud`, `IT Infrastructure`, `NoSQL` absent from all categories |

**Proof of failure**: Add the 11 new tests to `tests/test_web_hygiene.py` first (before editing `web/`), run `uv run python -m unittest tests.test_web_hygiene -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **280 tests** (269 baseline + 11 new), all pass (`OK`), with zero Node v24 tests skipped.

2. **Web lint & production build** (verify no `.env*` other than `.env.example` exists in `web/`):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\web"
Get-ChildItem -Force -Filter ".env*" | Select-Object Name
npm run lint
npm run build
cd ..
```
Expected: `npm run lint` exits `0` (0 errors, 0 warnings) and `npm run build` exits `0`.

3. **Scope & em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='web/src/lib/market-helpers.ts web/src/lib/turso.ts web/src/app/analytics/page.tsx web/src/components/AnalyticsWorkspace.tsx web/src/components/SkillGapMatcher.tsx web/src/components/AnalyticsCharts.tsx web/src/components/AnalyticsSkeleton.tsx tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.9-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.9 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.9)

- Changes to Python ingestion pipeline (`src/`), `src/storage/schema.py`, `web/package.json`, or `.github/workflows/`.
- Changes to `/` Blueprint catalog or `/blueprints/[id]` reader pages.
- Production Turso writes, manual CI triggers, or Anthropic/Claude Haiku activation.

## Needs the User (after Build & Review)

1. Review live visual verification (desktop + mobile) and approve `git commit` / `git push` once Stage 03 Review returns `APPROVED` (this will deploy the redesigned `/analytics` page to Vercel).
