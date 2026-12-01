# Task 7.9 Review Report: Full Redesign of `/analytics` (Job-Seeker UX, Unified Explorer, Role Filters & Data Hygiene)

- **Task ID**: 7.9
- **Date**: 2026-12-01
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - New: `web/src/components/AnalyticsWorkspace.tsx`
  - Modified: `web/src/lib/market-helpers.ts`, `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `web/src/components/SkillGapMatcher.tsx`, `web/src/components/AnalyticsCharts.tsx`, `web/src/components/AnalyticsSkeleton.tsx`, `tests/test_web_hygiene.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.9 redesigns `/analytics` into a plain-English, job-seeker-focused workspace powered by a single consistent Entry/Junior job denominator (`jobsWithSkillsCount === totalTechJobs`). It introduces `AnalyticsWorkspace.tsx` to coordinate bidirectional stack state between `SkillGapMatcher` ("Check Your Stack" at the top, initialized with `[]` for a clean guided empty state and excluding `0%` blueprint matches) and `AnalyticsCharts` (a single Recharts-free `Market Demand Explorer` with category tabs including `Cloud & Tools`, role filter pills, `%` + `(n=XX)`, and `+ Add`/`In Stack` toggles, plus a unified `Entry/Junior Compensation Benchmarks` table with `min-max` ranges and `n >= 5` sample badges). All independent verification gates pass with zero blocking issues.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` across all 9 Task 7.9 target/bookkeeping paths.
- Every path returned exit code `1` (none git-ignored).

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` contain only Task 7.9 allowlisted paths (`web/src/components/AnalyticsWorkspace.tsx`, `web/src/lib/market-helpers.ts`, `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `web/src/components/SkillGapMatcher.tsx`, `web/src/components/AnalyticsCharts.tsx`, `web/src/components/AnalyticsSkeleton.tsx`, `tests/test_web_hygiene.py`), bookkeeping (`docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`), and `workflow/stages/01_spec/output/task-7.9-spec.md`.
- Zero changes to `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `src/`, `.github/workflows/`, DB schema, or `AGENTS.md`.

### Deliverable, Design & Invariant Checks
- **`web/src/lib/market-helpers.ts`**:
  - Remains pure, zero-import, erasable TypeScript directly runnable in Node v24.
  - Merges `Data Analysis`/`Data Analytics` -> `"Data Analytics"`, moves `.NET` into `KNOWN_FWS` (`framework`) and guards `classifySkillCategory` against non-language leakage into `Languages`.
  - Adds `KNOWN_TOOLS` and `GENERIC_NOISE_SKILLS` (`Cloud`, `IT Infrastructure`, `NoSQL`, etc.) via `isGenericNoiseSkill`, applied across both `aggregateMarketRows` and `mergeSkillStatsRows`.
  - Implements `classifyJobRole` (EN + TH titles + skill signature fallback) and `aggregateMarketRows` returning consistent `analyzedPostingsCount`, `jobsWithSkillsCount`, `roleBreakdown`, `skillsByRole`, `cloudAndTools`, `overallAvgSalary`, and `topCompensatedSkills` with `min_salary`/`max_salary`/`avg_salary` and `n >= 5` THB floor.
- **`web/src/lib/turso.ts`**:
  - Static/parameterized SQL only; preserves `NOT IN ('non-tech', 'senior', 'lead')`, `isExcludedExperienceLevel`/`isSeniorTitle`, `mergeSkillStatsRows` fallback, and fixed secret-free startup log.
  - Unifies `getMarketAnalytics().totalJobs` and `getSkillGapBaseData().jobSkillsMap.size` (`totalTechJobs`) via identical `!isNonEngineeringSkill && !isGenericNoiseSkill` filtering.
  - In `calculateSkillGap`, returns empty `relevantBlueprints` when `userLowerSet.size === 0` and filters `b.matchPercentage > 0` before `.slice(0, 3)` when skills are selected.
- **`web/src/app/analytics/page.tsx`**:
  - Preserves `export const revalidate = 3600;`, calls `calculateSkillGap([])`, replaces all stale debug jargon and hardcoded `259` copy with plain-English KPI cards (`Analyzed Junior Jobs`, `#1 Most Requested Skill`, `Junior Avg Salary`, clickable `<Link href="/">Portfolio Blueprints</Link>`), and renders `<AnalyticsWorkspace>`.
- **`web/src/components/AnalyticsWorkspace.tsx`**:
  - Owns canonicalized `selectedSkills` state (capped at 30) and renders `SkillGapMatcher` above `AnalyticsCharts` with `addSkill`, `removeSkill`, `toggleSkill`, and `setStack`.
- **`web/src/components/SkillGapMatcher.tsx`**:
  - Controlled by `AnalyticsWorkspace`, removes hardcoded `"259 Thailand Tech Jobs"` and telemetry jargon, uses dynamic `data.totalTechJobs`, provides 4 Entry/Junior presets (`Backend Junior`, `Frontend Junior`, `Full-Stack JS/TS`, `Data & Analytics`), guided empty state, clickable missing skill buttons (`onAddSkill`), and clean zero-match Blueprint empty state with `<Link href="/">Browse all blueprints</Link>`.
- **`web/src/components/AnalyticsCharts.tsx` & `web/src/components/AnalyticsSkeleton.tsx`**:
  - Zero `recharts` / `PieChart` / `BarChart` / `ResponsiveContainer` imports.
  - Unified `Market Demand Explorer` with WAI-ARIA `role="tablist"`/`role="tab"` (`All`, `Languages`, `Frameworks`, `Databases`, `Cloud & Tools`), `aria-pressed` role filter pills, `%` + `(n=XX)` in `font-mono tabular-nums`, `+ Add`/`In Stack` `onToggleSkill` buttons (`min-h-[44px]` on mobile), and footer CSV/JSON exports.
  - Unified `Entry/Junior Compensation Benchmarks` table with inline avg salary bars, `min_salary - max_salary` ranges, and `n >= 5` / `Small sample` badges.
  - `focus-visible` rings, `motion-reduce:transition-none` / `motion-reduce:animate-none`, and section-matched `AnalyticsSkeleton` verified.
- **`docs/contexts/task-ledger.md`**: Task 7.9 added and ticked under Phase 7.

### Root Cause & Test Validity (`tests/test_web_hygiene.py`)
All 11 new tests (preserving all 27 existing tests untouched) are 100% hermetic, use `pathlib.Path`/`encoding="utf-8"`, make zero network/Turso calls, and fail on pre-Task-7.9 code:
- `TestAnalyticsRedesignHygiene` (5 source tests): verify removal of `"259 Thailand Tech Jobs"` and debug jargon, `AnalyticsWorkspace` + `calculateSkillGap([])` + `"/"` link, removal of `PieChart`/`recharts` + `Cloud & Tools` + `onToggleSkill`, `matchPercentage > 0` + interactive `onAddSkill`, and `SkillGapMatcher` rendered before `AnalyticsCharts`.
- `TestMarketHelpersRedesignBehavior` (6 Node v24 tests): verify `canonicalizeSkill`/`classifySkillCategory` (`Data Analytics`, `.NET`), `isGenericNoiseSkill`, `classifyJobRole` (EN/TH/skill fallback), `aggregateMarketRows` denominator/role/tools/salary `min-max` with `n >= 5`, and `mergeSkillStatsRows` noise/category hygiene.

---

## 3. Verification & Quality Gates

### Python & Node v24 Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, and `LLM_PROVIDER` before execution.
- `uv run python -m unittest tests.test_web_hygiene -v`: **38 / 38 passed** (0 skipped).
- `uv run python -m unittest discover tests`: **280 / 280 passed** in `20.446s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Verified only `web/.env.example` exists in `web/` (no `.env`, `.env.local`, or `.env.production*`).
- `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
- `cd web; npm run build`: exited `0` (`Next.js 16.4.6 (Turbopack)`, compiled in `1052ms`, TypeScript `3.6s`, static pages `9/9` with `/` and `/analytics` `Revalidate 1h`, zero DB URL leaks).

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 11 Task 7.9 target, test, spec, and bookkeeping files (and this review report).
- Verified zero banned jargon/debug phrases and compliant accessibility/responsive/reduced-motion primitives.

---

## 4. What Was NOT Verified

- Live Turso database queries and live browser visual rendering of `/analytics` against production data.
- `git commit`, `git push`, `python main.py run|alert|analyze`, or CI workflow runs (prohibited without direct user approval).

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, Task 7.9 spec requirements, UI/a11y/copy hygiene checks, scope checks, and repo invariants passed with zero blocking defects.

---

## 6. Rule Candidates

None
