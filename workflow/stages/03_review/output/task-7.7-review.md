# Task 7.7 Review Report: Web Analytics 0% Chart Fix, Skill Canonicalization, Blueprint Deduplication & Entry-Level Filtering

- **Task ID**: 7.7
- **Date**: 2026-11-30
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - New: `web/src/lib/market-helpers.ts`
  - Modified: `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `tests/test_web_hygiene.py`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
  - Preserved in working tree (already APPROVED): Task 7.6 files (`src/extractor/seniority.py`, `.env.example`, `gemini_filter.py`, `main.py`, `state_manager.py`, `src/extractor/llm_extractor.py`, `src/generator/ideation_engine.py`, `src/generator/markdown_exporter.py`, `src/scrapers/jobsdb.py`, `src/storage/db.py`, `src/storage/schema.py`, `src/storage/turso_client.py`, `tests/test_analyzer.py`, `tests/test_cli.py`, `tests/test_extractor.py`, `tests/test_generator.py`, `tests/test_scrapers.py`, `tests/test_state_manager.py`, `tests/test_storage.py`, `workflow/stages/01_spec/output/task-7.6-spec.md`, `workflow/stages/03_review/output/task-7.6-review.md`)
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.7 fixes the `0%` chart denominator bug on `/analytics` by replacing the raw `SELECT COUNT(*) FROM jobs` denominator with the analyzed Entry-level / Junior (`0-2` yrs) job count and clamping non-zero percentages via `computeSkillPercentage`, adds a pure zero-import helper module (`web/src/lib/market-helpers.ts`) with full parity to Task 7.6 Python seniority filtering, skill canonicalization, weighted THB salary merging, non-engineering compensation exclusion, blueprint tech-stack cleaning, and normalized/overlap-aware blueprint deduplication (`dedupeProjects`), updates `web/src/lib/turso.ts` and `web/src/app/analytics/page.tsx`, and appends 10 hermetic source and Node v24 tests to `tests/test_web_hygiene.py`. All independent verification gates pass with zero blocking issues.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` across all 5 Task 7.7 target/bookkeeping paths (`web/src/lib/market-helpers.ts`, `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`).
- All 5 paths returned exit code `1` (none git-ignored).

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` contain only:
  - Preserved uncommitted Task 7.6 files (`APPROVED` in `workflow/stages/03_review/output/task-7.6-review.md`).
  - Allowed Task 7.7 target paths (`web/src/lib/market-helpers.ts`, `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `tests/test_web_hygiene.py`).
  - Bookkeeping and stage outputs (`docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`, `workflow/stages/01_spec/output/task-7.7-spec.md`).
- Zero changes to `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `.github/workflows/`, `AGENTS.md`, or Python `src/`.

### Deliverable & Invariant Checks
- **`web/src/lib/market-helpers.ts:1-602`**:
  - Pure, zero-import, strictly erasable TypeScript runnable directly in Node v24.
  - `EXCLUDE_SENIORITY_EN` (24 ASCII terms with boundary regexes keeping `SRE`, `Headless`, `MVP`, `VPN` safe), `EXCLUDE_SENIORITY_TH` (5 Thai terms), `EXCLUDED_EXPERIENCE_LEVELS`, `isSeniorTitle`, and `isExcludedExperienceLevel` match `src/extractor/seniority.py`.
  - `canonicalizeSkill` and `KNOWN_*` sets match `src/storage/schema.py` (merging `SQL Server`, `.NET`, `MySQL`, `NoSQL`, `REST API`, `GraphQL`, `CI/CD`, `C#`, `Spring Boot`, `NestJS`, `Express`, `GitHub Actions`, `Power BI`, `BigQuery`, and stripping version suffixes).
  - `isNonEngineeringSkill` excludes management/office/soft skills from compensation leaderboards; `cleanBlueprintTechStack` strips baseline tools (`git`, `github`, `gitlab`, `vs code`, `vscode`, `bash`, `postman`, `jira`) and deduplicates.
  - `computeSkillPercentage` clamps to `[0, 100]`, rounds `>= 1%` to integer, and returns `>= 0.1%` for `(0, 1%)` so non-zero counts never render as `0%`.
  - `mergeSkillStatsRows` merges canonical aliases, computes weighted THB salary averages with `sample_count >= 5`, uses `effectiveDenominator = Math.max(analyzedJobsCount, maxMergedJobCount, 1)`, and excludes non-engineering skills.
  - `normalizeBlueprintTitle`, `isDuplicateBlueprintTitle`, and `dedupeProjects` implement Section 5.1.4 (stopwords, light singularization, exact match, token Jaccard `>= 0.6`, overlap coefficient `>= 0.66` with `>= 2` shared tokens, bigram Dice `>= 0.78`, keeping newest `created_at DESC, id DESC`).
- **`web/src/lib/turso.ts`**:
  - All SQL queries are static/parameterized (no interpolation); respects live Turso schema (`role` column only, never `target_role`, preserves `no such column: provenance` fallback); preserves fixed startup log (`turso.ts:51`) with zero DB URL/token leaks.
  - `FALLBACK_BLUEPRINT_TITLES` (`turso.ts:20-27`) includes all 6 Python fallback archetypes.
  - `getAllProjects()` and `getProjectById()` clean `tech_stack` via `cleanBlueprintTechStack`; `getAllProjects()` deduplicates via `dedupeProjects`.
  - `getMarketAnalytics()` queries Entry/Junior analyzed jobs (`NOT IN ('non-tech', 'senior', 'lead')` + `isSeniorTitle` filter), uses `getAllProjects().length` for `totalBlueprints`, uses `mergeSkillStatsRows` on the fast path, and uses `computeSkillPercentage` + `aggregateCompensationRows` on the fallback path.
  - `getSkillGapBaseData()` excludes `('non-tech', 'senior', 'lead')` and `isSeniorTitle` in both skills and salary queries and aggregates alias-merged weighted salaries (`sampleCount >= 5`, `!isNonEngineeringSkill`).
- **`web/src/app/analytics/page.tsx:54,103-105`**: Updates `Analyzed Postings` subtext to `"Entry & Junior (0-2 yrs)"` and header subtitle to reflect entry-level and junior (`0-2` yrs) Thailand postings with zero em dashes and no layout regression.
- **`docs/contexts/task-ledger.md:151-152`**: Preserves Task 7.6 checked entry and adds checked Task 7.7 entry under Phase 7.

### Root Cause & Test Validity (`tests/test_web_hygiene.py`)
All 10 new tests (preserving all 17 existing tests untouched) are 100% hermetic, use `pathlib.Path` with `encoding="utf-8"`, make zero network or live Turso calls, and fail on pre-Task-7.7 code:
- `TestWebMarketHygiene` (3 source tests) -> depend on `web/src/lib/turso.ts:5-27,260-360,540-585` (`./market-helpers` imports/calls, removal of raw `SELECT COUNT(*) AS total FROM jobs` and `SELECT COUNT(DISTINCT title) AS total FROM generated_projects`, `'senior'`/`'lead'` SQL exclusions, and all 6 `FALLBACK_BLUEPRINT_TITLES`).
- `TestMarketHelpersBehavior` (7 Node v24 tests via temp `.mts`) -> depend on `web/src/lib/market-helpers.ts:1-602` (`computeSkillPercentage`, `canonicalizeSkill`, `mergeSkillStatsRows`, `cleanBlueprintTechStack`, `dedupeProjects`, `isSeniorTitle`, `isExcludedExperienceLevel`).

---

## 3. Verification & Quality Gates

### Python Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `SEARCH_KEYWORDS`, `TITLE_FILTER`, and `GEMINI_ENABLED` before execution.
- `uv run python -m unittest tests.test_web_hygiene -v`: **27 / 27 passed** in `3.729s` (all 17 Node v24 behavioral tests executed on Node v24, 0 skipped).
- `uv run python -m unittest discover tests`: **257 / 257 passed** in `19.495s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Verified only `web/.env.example` exists in `web/` (no `.env`, `.env.local`, or `.env.production*`).
- `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
- `cd web; npm run build`: exited `0` on the first run (`Next.js 16.4.6 (Turbopack)`, compiled in `1003ms`, TypeScript `3.1s`, static pages `9/9` with `/` and `/analytics` `Revalidate 1h`, zero DB URL leaks).

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 7 Task 7.7 target, test, spec, and bookkeeping files (`web/src/lib/market-helpers.ts`, `web/src/lib/turso.ts`, `web/src/app/analytics/page.tsx`, `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`, `workflow/stages/01_spec/output/task-7.7-spec.md`).

---

## 4. What Was NOT Verified

- Live Turso database queries against production data for `/`, `/analytics`, `/blueprints/[id]`, or `/api/skill-gap`.
- Live visual browser rendering of `/analytics` against production data after Vercel deployment.
- Post-deploy GitHub Actions `SEARCH_KEYWORDS` / `skill_stats` refresh and `/api/revalidate` execution.

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, spec requirements (including Section 5.1.4), scope checks (preserving Task 7.6 intact), and repo invariants passed with zero blocking defects.

---

## 6. Rule Candidates

None
