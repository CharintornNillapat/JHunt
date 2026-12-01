# Build Report: Task 7.9 - Analytics Redesign, Consistent Denominators, Role Filters, Stack Sync & Plain-English Telemetry

## Summary
- **Task ID**: 7.9
- **Status**: BUILT
- **Spec**: `workflow/stages/01_spec/output/task-7.9-spec.md`
- **Target**: Redesign `/analytics` end to end so job seekers land directly on an interactive `Check Your Stack` workspace starting from an empty stack (`[]`) with 4 junior starter presets, inspect unified `Market Demand Explorer` breakdowns with consistent Entry/Junior denominators, role filters (`All`, `Backend`, `Frontend`, `Full-Stack`, `Data`, `AI/ML`, `DevOps`), bidirectional stack sync (`+ Add` / `In Stack`), clickable missing blueprint skills, noise/misclassification fixes (`Cloud`, `IT Infrastructure`, `NoSQL`, `.NET`, `Data Analytics`), and unified THB salary benchmarks (`sample_count >= 5`) without `recharts` pie charts, `0%` blueprint cards, or hardcoded stale copy (`259`).

---

## 1. Deliverables & Created / Modified Files

### 1.1 `web/src/lib/market-helpers.ts` (Edited)
- Expanded `KNOWN_FWS` (`.net`, `asp.net`, `asp.net core`, `express`, `nestjs`, `spring`, `laravel`, `gin`, `flutter`, `tailwind css`) and added `KNOWN_TOOLS` (`docker`, `kubernetes`, `git`, `linux`, `aws`, `gcp`, `azure`, `terraform`, `ci/cd`, `jenkins`, `github actions`, `grafana`, `prometheus`, `data analytics`, `power bi`, `tableau`, `pandas`, `numpy`, `scikit-learn`, `pytorch`, `tensorflow`, `airflow`, `dbt`, `spark`, `kafka`, `redis`, `nginx`, `figma`).
- Added `GENERIC_NOISE_SKILLS` and `isGenericNoiseSkill()` to drop unhelpful umbrella labels (`cloud`, `it infrastructure`, `infrastructure`, `nosql`, `databases`, `programming`, `software development`, `web development`, `backend`, `frontend`, `fullstack`, `full-stack`, `software engineering`, `computer science`, `it`, `tech`, `technology`, `english`, `communication`, `teamwork`).
- Updated `canonicalizeSkill()` to merge `data analysis` / `data analytics` into `Data Analytics` alongside existing canonical rules, and hardened `classifySkillCategory()` so `.NET`, frameworks, databases, and tools cannot leak into `Languages`.
- Added `MARKET_ROLES` (`Backend`, `Frontend`, `Full-Stack`, `Data`, `AI/ML`, `DevOps`, `General SWE`), `classifyJobRole()` (matching EN/TH titles and skill-signature fallback aligned with `src/analyzer/role_classifier.py`), and `aggregateMarketRows()` (consistent Entry/Junior `jobsWithSkillsCount` denominator, `analyzedPostingsCount`, overall/per-role skill distributions, `cloudAndTools`, and THB `min_salary`/`max_salary`/`avg_salary` with `sample_count >= 5`).
- Updated `mergeSkillStatsRows()` fallback to filter generic noise via `isGenericNoiseSkill()`, reclassify items accurately, and populate `cloudAndTools`.

### 1.2 `web/src/lib/turso.ts` (Edited)
- Extended `CompensatedSkillItem` (`min_salary?`, `max_salary?`) and `MarketAnalytics` (`analyzedPostingsCount`, `overallAvgSalary`, `overallSalarySampleCount`, `cloudAndTools`, `roleBreakdown`, `skillsByRole`).
- Updated `getMarketAnalytics()` primary path to aggregate raw Entry/Junior `skills_extracted` JOIN `jobs` rows via `aggregateMarketRows()` while retaining `WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))` filters and the pre-aggregated `skill_stats` fallback.
- Aligned `getSkillGapBaseData()` with `!isNonEngineeringSkill(canonical) && !isGenericNoiseSkill(canonical)` and updated `calculateSkillGap()` to start from an empty stack cleanly and exclude `0%` blueprint matches (`scoredBlueprints.filter((b) => b.matchPercentage > 0).slice(0, 3)`).

### 1.3 `web/src/components/AnalyticsWorkspace.tsx` (New)
- Added `"use client"` workspace coordinator holding shared `selectedSkills` (`string[]`) state initialized from `initialSkillGap.userSkills`, passing controlled `selectedSkills`, `onAddSkill`, `onRemoveSkill`, `onToggleSkill`, `onResetSkills`, and `onApplyPreset` props to `<SkillGapMatcher>` (first) and `<AnalyticsCharts>` (second).

### 1.4 `web/src/components/SkillGapMatcher.tsx`, `web/src/components/AnalyticsCharts.tsx`, `web/src/components/AnalyticsSkeleton.tsx`, & `web/src/app/analytics/page.tsx` (Edited)
- Rewrote `web/src/components/SkillGapMatcher.tsx` with controlled `selectedSkills`, plain-English headings (`Check Your Stack`, `What to Learn Next`), 4 junior `STACK_PRESETS`, dynamic `totalTechJobs` coverage readout, guided empty state, clickable `+ {skill}` buttons on missing blueprint skills, and filtered blueprint matches without `0% Stack Match` cards.
- Rewrote `web/src/components/AnalyticsCharts.tsx` removing `recharts` / `PieChart` completely, combining Role Mix + Language + Framework + Database + Cloud & Tools into the interactive `Market Demand Explorer` (role filter pills, WAI-ARIA `role="tablist"` / `role="tab"` category tabs, horizontal percentage/`(n=...)` bars, bidirectional `+ Add` / `In Stack` stack toggles, CSV/JSON export), and unifying compensation into the `Entry/Junior Compensation Benchmarks` table with avg salary bars, min-max observed ranges, and `n={sample_count} samples` badges.
- Updated `web/src/components/AnalyticsSkeleton.tsx` with section-matched loading placeholders and `motion-reduce:animate-none`.
- Updated `web/src/app/analytics/page.tsx` to call `calculateSkillGap([])`, render `<AnalyticsWorkspace>`, replace all stale hardcoded `259` copy and telemetry jargon with plain-English KPI cards (`Entry/Junior Roles Analyzed`, `Distinct Skills Tracked`, `Most Requested Skill`, `Avg Junior Salary`), and link directly to `/` (`Portfolio Blueprints`).

### 1.5 Tests & Bookkeeping
- Added 11 hermetic source/hygiene and Node v24 tests (`TestAnalyticsRedesignHygiene` and `TestMarketHelpersRedesignBehavior`) in `tests/test_web_hygiene.py`.
- Updated `docs/contexts/task-ledger.md` with Task 7.9 under Phase 7 and wrote this build report.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_web_hygiene -v` after adding the 11 new tests to `tests/test_web_hygiene.py` and before editing `web/` production files:

```text
FAIL: test_analytics_charts_removes_pie_chart_and_supports_role_and_stack_sync (tests.test_web_hygiene.TestAnalyticsRedesignHygiene.test_analytics_charts_removes_pie_chart_and_supports_role_and_stack_sync)
FAIL: test_analytics_page_uses_workspace_and_empty_initial_stack (tests.test_web_hygiene.TestAnalyticsRedesignHygiene.test_analytics_page_uses_workspace_and_empty_initial_stack)
FAIL: test_analytics_removes_hardcoded_259_and_internal_jargon (tests.test_web_hygiene.TestAnalyticsRedesignHygiene.test_analytics_removes_hardcoded_259_and_internal_jargon)
FAIL: test_analytics_workspace_renders_skill_gap_before_demand_explorer (tests.test_web_hygiene.TestAnalyticsRedesignHygiene.test_analytics_workspace_renders_skill_gap_before_demand_explorer)
FAIL: test_skill_gap_excludes_zero_percent_blueprint_matches (tests.test_web_hygiene.TestAnalyticsRedesignHygiene.test_skill_gap_excludes_zero_percent_blueprint_matches)
FAIL: test_aggregate_market_rows_computes_salary_min_max_avg_with_sample_floor (tests.test_web_hygiene.TestMarketHelpersRedesignBehavior.test_aggregate_market_rows_computes_salary_min_max_avg_with_sample_floor)
FAIL: test_aggregate_market_rows_produces_consistent_denominator_role_filters_and_tools (tests.test_web_hygiene.TestMarketHelpersRedesignBehavior.test_aggregate_market_rows_produces_consistent_denominator_role_filters_and_tools)
FAIL: test_canonicalize_skill_merges_data_analytics_and_classifies_dotnet_as_framework (tests.test_web_hygiene.TestMarketHelpersRedesignBehavior.test_canonicalize_skill_merges_data_analytics_and_classifies_dotnet_as_framework)
FAIL: test_classify_job_role_handles_english_and_thai_titles_and_skill_fallback (tests.test_web_hygiene.TestMarketHelpersRedesignBehavior.test_classify_job_role_handles_english_and_thai_titles_and_skill_fallback)
FAIL: test_is_generic_noise_skill_filters_cloud_it_infrastructure_and_nosql (tests.test_web_hygiene.TestMarketHelpersRedesignBehavior.test_is_generic_noise_skill_filters_cloud_it_infrastructure_and_nosql)
FAIL: test_merge_skill_stats_rows_filters_generic_noise_and_moves_dotnet_out_of_languages (tests.test_web_hygiene.TestMarketHelpersRedesignBehavior.test_merge_skill_stats_rows_filters_generic_noise_and_moves_dotnet_out_of_languages)
Ran 38 tests in 6.217s
FAILED (failures=11)
```

---

## 3. Verification Results

- **Full Python & Node v24 Hermetic Suite** (`TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER` unset, no network):
  - `uv run python -m unittest discover tests -v`: **280/280 tests passed** (`OK`).
  - `uv run python -m unittest tests.test_web_hygiene -v`: **38/38 tests passed** (`OK`).
- **Next.js Lint & Production Build** (run inside `web/` with public/Turso/revalidate env vars unset; only `.env.example` present):
  - `npm run lint`: exited `0` (0 errors, 0 warnings).
  - `npm run build`: exited `0` (TypeScript check and all 9 routes built cleanly).
- **Hygiene & Scope Checks**:
  - `U+2014` em-dash count across all touched/new files and Task 7.9 spec: **0**.
  - Scope limited strictly to Task 7.9 allowlisted files plus bookkeeping (`docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`); `web/package.json`, `web/package-lock.json`, `requirements*`, `src/`, `.github/workflows/`, and `AGENTS.md` untouched.

## 4. Not Verified (Out of Scope / Environment Boundaries)
- Live Turso database queries and interactive browser rendering against production data (no production `TURSO_DATABASE_URL` or live browser inspection run in Stage 02).
- `git commit`, `git push`, `python main.py run|alert|analyze`, or CI workflow runs (prohibited without direct user approval).
