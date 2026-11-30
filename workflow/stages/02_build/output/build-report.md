# Build Report: Task 7.7 - Web Analytics 0% Chart Fix, Skill Canonicalization, Blueprint Deduplication & Entry-Level Filtering

## Summary
- **Task ID**: 7.7 (follows Task 7.6, which reached `APPROVED` in `workflow/stages/03_review/output/task-7.6-review.md` and remains intact in the working tree)
- **Status**: BUILT
- **Spec**: `workflow/stages/01_spec/output/task-7.7-spec.md` (with Option B normalized stopword + token-overlap refinement in Section 5.1.4 confirmed by `JHunt Spec & Plan`)
- **Target**: Fix the `0%` chart denominator bug on `/analytics`, align TypeScript skill canonicalization, weighted THB salary merging, non-engineering compensation exclusion, and Entry-level / Junior (`0-2` yrs) filtering with Python Task 7.6 invariants, clean legacy blueprint `tech_stack` tags and deduplicate near-identical historical blueprints on read, update `/analytics` copy without visual layout overhaul, and verify `257/257` Python/Node tests plus clean `npm run lint` and `npm run build` with zero `U+2014` em dashes.

---

## 1. Deliverables & Created / Modified Files

### 1.1 `web/src/lib/market-helpers.ts` (New)
- Created a pure, zero-import, strictly erasable TypeScript module runnable directly in Node.js v24.
- Exported `EXCLUDE_SENIORITY_EN` (24 ASCII terms with boundary-safe regex matching so `SRE`, `Headless`, `MVP`, and `VPN` remain safe), `EXCLUDE_SENIORITY_TH` (5 Thai terms), `EXCLUDED_EXPERIENCE_LEVELS`, `isSeniorTitle`, and `isExcludedExperienceLevel`.
- Exported `KNOWN_LANGUAGES`, `KNOWN_CLOUDS`, `KNOWN_DBS`, `KNOWN_FWS`, `canonicalizeSkill`, `classifySkillCategory`, `isNonEngineeringSkill`, and `cleanBlueprintTechStack` (parses JSON or CSV stacks, canonicalizes aliases like `SQL Server` and `.NET`, strips version suffixes and baseline noise like `Git`).
- Exported `RawSkillStatRow`, `computeSkillPercentage` (clamped at `100`, integer above `1%`, minimum `0.1%` below `1%` for non-zero counts), and `mergeSkillStatsRows` (canonical merging, weighted THB salary averages with `sample_count >= 5`, denominator `max(analyzedJobsCount, maxMergedJobCount, 1)`, non-engineering filter).
- Exported `normalizeBlueprintTitle`, `isDuplicateBlueprintTitle`, and `dedupeProjects` (newest-first retention across exact normalized matches, token Jaccard `>= 0.6`, token overlap coefficient `>= 0.66` with `>= 2` shared tokens, and bigram Dice `>= 0.78`).

### 1.2 `web/src/lib/turso.ts` (Edited)
- Imported `./market-helpers` helpers and re-exported `canonicalizeSkill` alongside existing exports without altering `TURSO_DATABASE_URL` non-secret logging or provenance fallbacks.
- Expanded `FALLBACK_BLUEPRINT_TITLES` from 3 to all 6 fallback archetype titles from `src/generator/ideation_engine.py`.
- Updated `getAllProjects()` (`ORDER BY created_at DESC, id DESC`) and `getProjectById()` to clean `tech_stack` via `cleanBlueprintTechStack(...)` and deduplicate `getAllProjects()` via `dedupeProjects(...)`.
- Replaced raw `SELECT COUNT(*) AS total FROM jobs` and `SELECT COUNT(DISTINCT title) AS total FROM generated_projects` in `getMarketAnalytics()` with Entry-level / Junior analyzed job counting (`NOT IN ('non-tech', 'senior', 'lead')` plus `isExcludedExperienceLevel` and `isSeniorTitle` checks) and `dedupedProjects.length` so `/` and `/analytics` match.
- Updated `getMarketAnalytics()` fast path (`skill_stats` via `mergeSkillStatsRows`) and fallback path (raw `skills_extracted` joined with `jobs.title`, `computeSkillPercentage`, shared `aggregateCompensationRows` helper for `>= 5` THB samples excluding Senior/Lead/Non-Tech and non-engineering skills).
- Updated `getSkillGapBaseData()` to exclude `('non-tech', 'senior', 'lead')` and `isSeniorTitle` in both the skills and THB salary queries, and aggregate alias-merged weighted salaries via `aggregateCompensationRows`.

### 1.3 `web/src/app/analytics/page.tsx` (Edited)
- Updated `Analyzed Postings` HUD card subtext to `"Entry & Junior (0-2 yrs)"`.
- Updated header subtitle copy to reflect entry-level and junior (`0-2` yrs) software engineering postings in Thailand with verifiable tech stack requirements and THB compensation benchmarks (zero em dashes).

### 1.4 Tests & Bookkeeping
- Appended 10 new hermetic tests (`TestWebMarketHygiene` source assertions + `TestMarketHelpersBehavior` executing `web/src/lib/market-helpers.ts` directly in Node v24 via temp `.mts`) to `tests/test_web_hygiene.py`, leaving all 17 existing tests untouched.
- Updated `docs/contexts/task-ledger.md` with Task 7.7 under Phase 7 while keeping Task 7.6 checked intact.
- Generated this build report in `workflow/stages/02_build/output/build-report.md`.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_web_hygiene -v` after adding the 10 new tests and before creating or editing `web/` files:

```text
FAIL: test_canonicalize_skill_merges_sql_server_dotnet_and_strips_versions (tests.test_web_hygiene.TestMarketHelpersBehavior.test_canonicalize_skill_merges_sql_server_dotnet_and_strips_versions)
FAIL: test_clean_blueprint_tech_stack_strips_versions_git_and_deduplicates (tests.test_web_hygiene.TestMarketHelpersBehavior.test_clean_blueprint_tech_stack_strips_versions_git_and_deduplicates)
FAIL: test_compute_skill_percentage_prevents_zero_for_nonzero_mentions (tests.test_web_hygiene.TestMarketHelpersBehavior.test_compute_skill_percentage_prevents_zero_for_nonzero_mentions)
FAIL: test_dedupe_projects_collapses_plural_and_reordered_variants_keeping_latest (tests.test_web_hygiene.TestMarketHelpersBehavior.test_dedupe_projects_collapses_plural_and_reordered_variants_keeping_latest)
FAIL: test_is_excluded_experience_level_matches_python_contract (tests.test_web_hygiene.TestMarketHelpersBehavior.test_is_excluded_experience_level_matches_python_contract)
FAIL: test_is_senior_title_excludes_english_and_thai_senior_terms_safely (tests.test_web_hygiene.TestMarketHelpersBehavior.test_is_senior_title_excludes_english_and_thai_senior_terms_safely)
FAIL: test_merge_skill_stats_rows_computes_weighted_salary_and_excludes_non_engineering (tests.test_web_hygiene.TestMarketHelpersBehavior.test_merge_skill_stats_rows_computes_weighted_salary_and_excludes_non_engineering)
FAIL: test_turso_ts_excludes_senior_and_lead_in_sql (tests.test_web_hygiene.TestWebMarketHygiene.test_turso_ts_excludes_senior_and_lead_in_sql)
FAIL: test_turso_ts_fallback_titles_match_six_python_archetypes (tests.test_web_hygiene.TestWebMarketHygiene.test_turso_ts_fallback_titles_match_six_python_archetypes)
FAIL: test_turso_ts_uses_market_helpers_and_analyzed_job_denominator (tests.test_web_hygiene.TestWebMarketHygiene.test_turso_ts_uses_market_helpers_and_analyzed_job_denominator)
Ran 27 tests in 3.090s
FAILED (failures=10)
```

---

## 3. Verification & Quality Gates

### 3.1 Python & Node v24 Hermetic Test Suite
- Cleared environment variables before running: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`.
- Node.js runtime: `v24.19.0` (0 skipped Node tests).
- `uv run python -m unittest discover tests`: **Ran 257 tests - OK** (247 baseline including Task 7.6 + 10 new Task 7.7 tests).

### 3.2 Web Lint & Production Build
- Confirmed only `.env.example` exists in `web/` (`Get-ChildItem -Force -Filter ".env*"`).
- `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
- `cd web; npm run build`: exited `0` (`next build` Next.js 16.4.6 Turbopack compiled in 2.8s, TypeScript finished in 6.2s, generated static pages 9/9 with `/` and `/analytics` `Revalidate = 1h`).

### 3.3 Scope, Git Hygiene & Em Dash Scan
- `git diff --stat` and `git status --porcelain --untracked-files=all` contain only Task 7.6 approved files + Task 7.7 allowed target paths + bookkeeping/spec files (`workflow/stages/01_spec/output/task-7.7-spec.md`, `web/src/lib/market-helpers.ts`).
- Zero changes to `.github/workflows/`, `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, or Python `src/`.
- Em dash (`U+2014`) count across all Task 7.7 target, test, spec, and bookkeeping files: `0` everywhere.

---

## 4. What Was NOT Verified
- Live Turso database queries against production data for `/`, `/analytics`, `/blueprints/[id]`, or `/api/skill-gap` (no live Turso credentials present locally).
- Visual browser rendering of `/analytics` in a live running Next.js server against production data.
- Production CI refresh of `skill_stats` via `SEARCH_KEYWORDS` and `/api/revalidate` (human/ops post-deploy step).
