# Task 7.11 Spec: `/jobs` Board with Original Posting Links & Live Job Matches in `Check Your Stack`

## 1. Metadata & References

- **Task ID**: 7.11
- **Date**: 2026-12-03
- **Baseline**: Commit `f6afeef` (`main...origin/main`, clean working tree, following Task 7.10). Baseline hermetic test suite: 293 tests passing (`uv run python -m unittest discover tests`).
- **Target paths for Task 7.11 (complete allowed list for Stage 02/03 scope check)**:
  - **New**:
    - `web/src/app/jobs/page.tsx`
    - `web/src/components/JobsExplorer.tsx`
    - `web/src/components/JobsSkeleton.tsx`
  - **Edit**:
    - `web/src/lib/market-helpers.ts`
    - `web/src/lib/skill-gap-types.ts`
    - `web/src/lib/turso.ts`
    - `web/src/components/Navbar.tsx`
    - `web/src/components/SkillGapMatcher.tsx`
    - `web/src/app/sitemap.ts`
    - `web/src/app/api/revalidate/route.ts`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.11 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-ui`, `emil-design-eng`, `impeccable`.

## 2. Goal

Add a public `/jobs` board listing real Entry & Junior (0-2 yrs) Thailand tech job postings from Turso with sanitized external links, role/source/skill/salary filtering, and pagination, and connect `/analytics` `Check Your Stack` directly to top matching real job postings and `/jobs?skills=...`.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.11 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Web-only change: zero new npm or Python dependencies, zero DB schema changes. Do NOT modify `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `src/`, `main.py`, `.github/workflows/`, or `AGENTS.md`.
- **XSS & External URL Safety**:
  - Every `jobs.url` value from Turso MUST pass through `sanitizeExternalUrl()` before reaching any `<a href>` attribute, allowing ONLY `http:` and `https:` schemes (rejecting `javascript:`, `data:`, `vbscript:`, `file:`, and malformed URLs by returning `null`).
  - Every external job posting anchor MUST use `target="_blank" rel="noopener noreferrer"`. If `url` is `null`, render a non-clickable `"Link unavailable"` indicator instead of an anchor.
- **Plain, Job-Seeker-Friendly English Copy & Obsidian UI Standards**:
  - Match the plain English tone established in Task 7.9 (`/analytics`) with zero internal/debug jargon.
  - Use Obsidian dark surfaces (`#08080a` canvas, `bg-zinc-900/50`, `border-white/[0.08]`, `SpotlightCard`), `font-mono tabular-nums` for salaries, dates, match percentages, and counts.
  - Accessible focus rings (`focus-visible:ring-2 focus-visible:ring-cyan-400`), `aria-pressed` on filter toggles, `min-h-[44px]` touch targets on mobile, `motion-reduce:animate-none` / `motion-reduce:transition-none`, and zero horizontal overflow.
- **Web Module & Next.js 16 Rules**:
  - Read `web/AGENTS.md` before editing `web/`.
  - Keep `web/src/lib/market-helpers.ts` strictly pure, zero-import, erasable TypeScript so `tests/test_web_hygiene.py` executes it directly in Node v24.
  - Keep `/jobs` ISR-compatible (`export const revalidate = 3600;`) by reading URL query parameters (`?skills=`, `?skill=`, `?role=`, `?source=`) inside client component `JobsExplorer` via `useSearchParams()` wrapped in `<Suspense fallback={<JobsSkeleton />}>`.
- **Repository Invariants**:
  - Parameterized SQL only (never interpolate user input or secrets into SQL strings).
  - Use ONLY verified columns from `src/storage/schema.py` (`jobs`: `id, title, company, url, location, salary, work_type, raw_content, created_at, posted_at, source, min_salary, max_salary, currency`; `skills_extracted`: `job_id, skill_name, category, experience_level, must_have_skills, nice_to_have_skills, frameworks, databases, cloud_infra, tools` - never non-existent `s.skill`).
  - Preserve `NOT IN ('non-tech', 'senior', 'lead')` SQL filters plus `isExcludedExperienceLevel` and `isSeniorTitle` checks in TypeScript.
  - Never log `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, or secrets.
  - Tests: 100% hermetic, zero network calls, zero live Turso access, `pathlib.Path` + `encoding="utf-8"`.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **No `/jobs` route exists on the web dashboard**:
   - `web/src/app/` only has `/` (`page.tsx`), `/analytics` (`analytics/page.tsx`), and `/blueprints/[id]` (`blueprints/[id]/page.tsx`). Even though `src/storage/schema.py:53-69` stores `jobs.url`, `jobs.source`, `jobs.title`, `jobs.company`, `jobs.location`, `jobs.min_salary`, `jobs.max_salary`, `jobs.currency`, `jobs.posted_at`, and `jobs.created_at` in Turso, users have no UI to browse or open original job postings.
   - `web/src/components/Navbar.tsx:25-28` only links to `Blueprints` (`/`) and `Market Analytics` (`/analytics`).
   - `web/src/app/sitemap.ts:11-24` and `web/src/app/api/revalidate/route.ts:30-35` only include `/` and `/analytics`.
2. **`Check Your Stack` on `/analytics` shows counts and blueprints, but no concrete job postings**:
   - `web/src/lib/skill-gap-types.ts:33-41` (`SkillGapResponse`) returns `matchedJobsCount`, `coverageRate`, `recommendedSkills`, and `relevantBlueprints`, but has no `matchedJobs` array.
   - `web/src/lib/turso.ts:493-497` (`getSkillGapBaseData`) only selects `j.title AS job_title` from `jobs`, omitting `j.company`, `j.url`, `j.location`, `j.source`, `j.min_salary`, `j.max_salary`, `j.currency`, `j.posted_at`, and `j.created_at`.
   - `web/src/components/SkillGapMatcher.tsx:532-745` renders `Next Best Skills` and `Matching Portfolio Blueprints` only, giving users no way to click through to real matching job postings.

## 5. Proposed Changes

### 5.1 `web/src/lib/market-helpers.ts`

Add pure, zero-import, erasable-TypeScript types and helpers (preserving all existing exports):

1. **External URL Sanitizer & Source Normalizer**:
   ```ts
   export type JobSourceLabel = "JobThai" | "Blognone" | "JobsDB" | "Other";

   export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null
   export function normalizeJobSource(
     source: string | null | undefined,
     jobId?: string | null
   ): JobSourceLabel
   ```
   - `sanitizeExternalUrl`: trims input; returns `null` if empty; parses via `new URL(trimmed)` inside `try/catch`; returns `parsed.toString()` ONLY when `parsed.protocol === "https:" || parsed.protocol === "http:"`; otherwise returns `null`.
   - `normalizeJobSource`: checks lowercased `source` (`"jobthai"` -> `"JobThai"`, `"blognone"` -> `"Blognone"`, `"jobsdb"` -> `"JobsDB"`), falling back to `jobId` prefix (`jobthai_`, `blognone_`, `jobsdb_`), else `"Other"`.

2. **Job Posting Types, Query Parser, Filter & Stack Matcher**:
   ```ts
   export interface JobPostingItem {
     id: string;
     title: string;
     company: string;
     url: string | null;
     source: JobSourceLabel;
     location: string | null;
     salaryText: string | null;
     minSalary: number | null;
     maxSalary: number | null;
     currency: string | null;
     postedAt: string | null;
     experienceLevel: string | null;
     role: MarketRole;
     skills: string[];
   }

   export interface MatchedJobItem {
     id: string;
     title: string;
     company: string;
     url: string | null;
     source: JobSourceLabel;
     location: string | null;
     minSalary: number | null;
     maxSalary: number | null;
     currency: string | null;
     postedAt: string | null;
     role: MarketRole;
     matchedSkills: string[];
     missingSkills: string[];
     matchPercentage: number;
   }

   export interface JobFilterOptions {
     query?: string;
     role?: string;
     source?: string;
     skills?: readonly string[];
     salaryOnly?: boolean;
   }

   export function parseSkillsQueryParam(
     rawSkills: string | readonly string[] | null | undefined,
     rawSkill?: string | readonly string[] | null | undefined
   ): string[]

   export function filterJobPostings(
     jobs: readonly JobPostingItem[],
     filters: JobFilterOptions
   ): JobPostingItem[]

   export function rankMatchingJobs(
     jobs: readonly JobPostingItem[],
     userSkills: readonly string[],
     limit?: number
   ): MatchedJobItem[]
   ```
   - `parseSkillsQueryParam`: splits comma-separated values from `skills` and/or single `skill`, canonicalizes each via `canonicalizeSkill`, drops empties and duplicates (case-insensitive), and caps at 15 items.
   - `filterJobPostings`:
     - `query`: trimmed lowercase substring match across `title`, `company`, `location`, or `skills`.
     - `role`: when set and not `"All"`, matches `job.role === role`.
     - `source`: when set and not `"All"`, case-insensitive match against `job.source`.
     - `salaryOnly`: when `true`, requires `(job.currency ?? "").toUpperCase() === "THB"` and `((job.minSalary ?? 0) > 0 || (job.maxSalary ?? 0) > 0)`.
     - `skills`: when non-empty, canonicalizes requested skills into a lowercase set; keeps jobs matching at least one requested skill (OR match consistent with `Check Your Stack`), and sorts matching results by matched-skill count descending, then `(postedAt ?? "")` descending, then `id` descending.
   - `rankMatchingJobs`:
     - Returns `[]` if `userSkills` has zero valid canonical skills.
     - For each job with `job.skills.length > 0`, partitions `job.skills` into `matchedSkills` and `missingSkills` (deduplicated canonical names) and computes `matchPercentage = Math.round((matchedSkills.length / job.skills.length) * 100)`.
     - Excludes jobs with `matchedSkills.length === 0` (`matchPercentage === 0`).
     - Sorts by `matchPercentage DESC`, then `matchedSkills.length DESC`, then `(postedAt ?? "") DESC`, then `id DESC`, and slices top `limit` (default `6`).

### 5.2 `web/src/lib/skill-gap-types.ts`

- Add `MatchedJob` interface (matching `MatchedJobItem` fields: `id`, `title`, `company`, `url`, `source`, `location`, `minSalary`, `maxSalary`, `currency`, `postedAt`, `role`, `matchedSkills`, `missingSkills`, `matchPercentage`).
- Add `matchedJobs: MatchedJob[]` to `SkillGapResponse`.

### 5.3 `web/src/lib/turso.ts`

1. Import `JobPostingItem`, `normalizeJobSource`, `rankMatchingJobs`, and `sanitizeExternalUrl` from `./market-helpers` and re-export `JobPostingItem`.
2. Add `getJuniorJobPostings(limit = 500): Promise<JobPostingItem[]>`:
   - If `!turso`, log warning and return `[]`.
   - Clamp `safeLimit = Math.max(1, Math.min(Math.floor(limit), 1000))`.
   - Execute parameterized query against verified schema columns:
     ```sql
     SELECT
       j.id,
       j.title,
       j.company,
       j.url,
       j.location,
       j.salary,
       j.source,
       j.min_salary,
       j.max_salary,
       j.currency,
       j.posted_at,
       j.created_at,
       s.experience_level,
       s.skill_name,
       s.must_have_skills,
       s.nice_to_have_skills,
       s.frameworks,
       s.databases,
       s.cloud_infra,
       s.tools
     FROM jobs j
     LEFT JOIN skills_extracted s ON j.id = s.job_id
     WHERE (s.experience_level IS NULL OR LOWER(s.experience_level) NOT IN ('non-tech', 'senior', 'lead'))
     ORDER BY COALESCE(j.posted_at, j.created_at) DESC, j.id DESC
     LIMIT ?
     ```
     with `args: [safeLimit]`.
   - Filter out rows where `isExcludedExperienceLevel(row.experience_level)` or `isSeniorTitle(row.title) !== null` or missing `title`/`company`.
   - Deduplicate by `id`, parse and clean skills (dropping `isNonEngineeringSkill` and `isGenericNoiseSkill`), classify `role = classifyJobRole(title, skills)`, sanitize `url = sanitizeExternalUrl(row.url)`, normalize `source = normalizeJobSource(row.source, id)`, and set `postedAt = (row.posted_at || row.created_at) ? String(row.posted_at || row.created_at) : null`.
   - On query error, log error (no DB URL/token) and return `[]`.
3. Update `getSkillGapBaseData()` & `calculateSkillGap()`:
   - Expand the primary `skills_extracted s LEFT JOIN jobs j` query in `getSkillGapBaseData()` (`turso.ts:493-497`) to select `j.company, j.url, j.location, j.salary, j.source, j.min_salary, j.max_salary, j.currency, j.posted_at, j.created_at` alongside existing columns (still zero `s.skill`, preserving `NOT IN ('non-tech', 'senior', 'lead')`).
   - Add `jobPostings: JobPostingItem[]` to `SkillGapBaseData` (built in the same pass with `sanitizeExternalUrl`, `normalizeJobSource`, and `classifyJobRole`).
   - In `calculateSkillGap(userSkills)`:
     - Return `matchedJobs: []` when `!turso` or `userLowerSet.size === 0`.
     - Otherwise compute `matchedJobs = rankMatchingJobs(jobPostings, userSkills, 6)` and include it in `SkillGapResponse`.

### 5.4 New `web/src/app/jobs/page.tsx`

- Export `revalidate = 3600;` and plain-English `metadata`:
  - `title: "Junior Tech Jobs in Thailand"`
  - `description: "Browse entry-level and junior (0-2 yrs) software engineering job postings in Thailand with extracted tech stacks, disclosed THB salaries, and links to original job ads."`
- Fetch `const jobs = await getJuniorJobPostings(500);`.
- Render a compact Obsidian header (`Thailand Junior Tech Jobs`, plain-English subtitle, quick link to `/analytics` to benchmark stack) and wrap `<JobsExplorer jobs={jobs} />` inside `<Suspense fallback={<JobsSkeleton />}>`.

### 5.5 New `web/src/components/JobsExplorer.tsx`

- `"use client"` component accepting `{ jobs: JobPostingItem[] }`.
- Reads initial URL query params via `useSearchParams()`:
  - `skills` / `skill` via `parseSkillsQueryParam`
  - `role` (validated against `MARKET_ROLES`)
  - `source` (`JobThai`, `Blognone`, `JobsDB`)
- Filter toolbar:
  - Search input (`Search by title, company, location, or skill...`, `min-h-[44px]`).
  - Role filter pills (`All`, `Backend`, `Frontend`, `Full-Stack`, `Data`, `AI/ML`, `DevOps`) with `aria-pressed` and live counts.
  - Source filter pills (`All`, `JobThai`, `Blognone`, plus `JobsDB` only when present in `jobs`) with `aria-pressed`.
  - `Disclosed Salary Only` toggle button (`aria-pressed`, `min-h-[44px]`).
  - Active skill filter bar showing removable skill chips + `"Clear all filters"` button when any filter is active.
- Results list with pagination (`PAGE_SIZE = 20`, reset `visibleCount` to `20` whenever filters change, `"Show more jobs (X remaining)"` button at the bottom with `min-h-[44px]`):
  - Each job card displays:
    - Title, Company, Source badge (`JobThai` / `Blognone`), Role badge, Location (if present), Posted/Collected date (`formatDate`).
    - Disclosed THB monthly salary badge (`฿min - ฿max/mo` or `฿min/mo` in `font-mono tabular-nums`) when `currency === "THB"` and salary > 0.
    - Up to 6 clickable skill pills (clicking toggles that skill in the active skill filter) + `+N more` indicator.
    - **Open Original Posting** button: when `job.url` is non-null, render `<a href={job.url} target="_blank" rel="noopener noreferrer" ...>Open Original Posting</a>` (`min-h-[44px]`); when `null`, render a muted `"Link unavailable"` span.
- Clean empty state when 0 jobs match, with a `"Reset filters"` button.

### 5.6 New `web/src/components/JobsSkeleton.tsx`

- Obsidian loading skeleton mirroring the filter toolbar and 6 job cards (`animate-pulse motion-reduce:animate-none`, zero em dashes).

### 5.7 `web/src/components/Navbar.tsx`, `web/src/app/sitemap.ts`, `web/src/app/api/revalidate/route.ts`

- **`web/src/components/Navbar.tsx`**: Import `Briefcase` from `lucide-react` and add `{ href: "/jobs", label: "Jobs", icon: Briefcase }` between `Blueprints` and `Market Analytics` in `navItems`.
- **`web/src/app/sitemap.ts`**: Add `{ url: `${baseUrl}/jobs`, lastModified: new Date(), changeFrequency: "hourly", priority: 0.9 }` to `staticRoutes`.
- **`web/src/app/api/revalidate/route.ts`**: Call `revalidatePath("/jobs");` and return `paths: ["/", "/jobs", "/analytics"]`.

### 5.8 `web/src/components/SkillGapMatcher.tsx`

- Add a **Top Matching Jobs** section inside `SkillGapMatcher` (visible when `hasSelected` is true) using `data?.matchedJobs ?? []`:
  - Header: `Top Matching Jobs` + link button `<Link href={`/jobs?skills=${encodeURIComponent(selectedSkills.join(","))}`}>Browse all matching jobs</Link>`.
  - Render up to 6 compact job cards (`grid-cols-1 md:grid-cols-2 gap-3`):
    - Job title, company, source badge, location, disclosed THB salary (if present), and `${job.matchPercentage}% match` badge (`font-mono tabular-nums`).
    - Matched skill pills (emerald/cyan) + missing skill interactive buttons (`+ {skill}` calling `onAddSkill(skill)`).
    - **Open Posting** external link (`<a href={job.url} target="_blank" rel="noopener noreferrer">` only when `job.url` is non-null).
  - Clean empty state if `matchedJobs.length === 0` with link to `/jobs`.

### 5.9 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.11 entry under Phase 7 and tick `[x]` only after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.11 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` verification.

## 6. Hermetic Test Plan

Append **10 new hermetic tests** to `tests/test_web_hygiene.py` (preserving all existing tests untouched; zero network, zero live Turso).

**Class `TestJobsFeatureHygiene`** (5 source & SQL-schema parity tests):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_jobs_page_uses_isr_and_suspense_explorer` | `web/src/app/jobs/page.tsx` exists, sets `export const revalidate = 3600`, calls `getJuniorJobPostings`, and wraps `JobsExplorer` in `<Suspense` | `web/src/app/jobs/page.tsx` does not exist yet |
| `test_navbar_sitemap_and_revalidate_include_jobs_route` | `Navbar.tsx` has `href: "/jobs"`, `sitemap.ts` includes `/jobs`, and `api/revalidate/route.ts` calls `revalidatePath("/jobs")` | None of the 3 files include `/jobs` yet |
| `test_jobs_explorer_uses_safe_external_links_and_pagination` | `JobsExplorer.tsx` exists, uses `rel="noopener noreferrer"` and `target="_blank"`, uses `filterJobPostings` and `parseSkillsQueryParam`, and does not embed raw `javascript:` | `JobsExplorer.tsx` does not exist yet |
| `test_skill_gap_matcher_renders_matching_jobs_and_links_to_jobs_page` | `skill-gap-types.ts` defines `matchedJobs`, `turso.ts` calls `rankMatchingJobs`, and `SkillGapMatcher.tsx` renders `matchedJobs` with `/jobs?skills=` link and `rel="noopener noreferrer"` | `matchedJobs` is not wired in types, `turso.ts`, or `SkillGapMatcher.tsx` |
| `test_turso_ts_jobs_and_skill_gap_sql_match_python_sqlite_schema` | Extracts SQL literals from `getJuniorJobPostings` and updated `getSkillGapBaseData` in `web/src/lib/turso.ts` and executes them against in-memory SQLite initialized with `src.storage.schema.SCHEMA_STATEMENTS` (binding `[50]` for parameterized `LIMIT ?`), asserting returned rows contain `id`, `title`, `company`, `url`, `source`, `min_salary`, `max_salary`, `currency`, `posted_at` and zero non-existent columns | `getJuniorJobPostings` does not exist yet and `getSkillGapBaseData` does not select `company`/`url`/`source` |

**Class `TestJobsHelpersBehavior`** (5 Node v24 behavioral tests executing `web/src/lib/market-helpers.ts` directly):

| Test | Input | Expected |
|---|---|---|
| `test_sanitize_external_url_allows_http_https_and_blocks_xss_schemes` | `"https://www.jobthai.com/en/company/job/123"`, `"http://jobs.blognone.com/job/abc"`, `"javascript:alert(1)"`, `"JAVASCRIPT:void(0)"`, `"data:text/html,<script>x</script>"`, `"vbscript:msgbox(1)"`, `"file:///etc/passwd"`, `"not-a-url"`, `""`, `null` | First 2 return normalized URL strings; all 8 unsafe/invalid inputs return `null` |
| `test_normalize_job_source_resolves_source_and_id_prefix` | `("jobthai", "x")`, `("Blognone", "x")`, `(null, "jobthai_123")`, `("", "blognone_abc")`, `(null, "jobsdb_99")`, `(null, "other_1")` | `["JobThai", "Blognone", "JobThai", "Blognone", "JobsDB", "Other"]` |
| `test_parse_skills_query_param_handles_csv_and_single_skill_deduped` | `parseSkillsQueryParam("python, SQL, py, NextJS", "sql")` | `["Python", "SQL", "Next.js"]` |
| `test_filter_job_postings_applies_query_role_source_skills_and_salary_only` | 3 sample jobs across JobThai/Blognone, Backend/Frontend, with/without THB salary | Query, role, source, skills (OR match sorted by match count), and `salaryOnly` each filter accurately |
| `test_rank_matching_jobs_excludes_zero_match_and_sorts_by_match_then_date` | 3 sample jobs (100% match older, 100% match newer, 50% match, 0% match) with `userSkills=["Python", "SQL"]` | Excludes 0% match; orders 100% newer first, 100% older second, 50% third, with accurate `matchedSkills` and `missingSkills` |

**Proof of failure**: Add the 10 new tests to `tests/test_web_hygiene.py` first (before editing/creating `web/` files), run `uv run python -m unittest tests.test_web_hygiene -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **303 tests** (293 baseline + 10 new), all pass (`OK`), with zero Node v24 tests skipped.

2. **Web lint & production build** (verify no `.env*` other than `.env.example` exists in `web/`):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\web"
Get-ChildItem -Force -Filter ".env*" | Select-Object Name
npm run lint
npm run build
cd ..
```
Expected: `npm run lint` exits `0` (0 errors, 0 warnings) and `npm run build` exits `0` (confirming `/jobs` compiles cleanly as an ISR route).

3. **Scope & em-dash check**:
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='web/src/app/jobs/page.tsx web/src/components/JobsExplorer.tsx web/src/components/JobsSkeleton.tsx web/src/lib/market-helpers.ts web/src/lib/skill-gap-types.ts web/src/lib/turso.ts web/src/components/Navbar.tsx web/src/components/SkillGapMatcher.tsx web/src/app/sitemap.ts web/src/app/api/revalidate/route.ts tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.11-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.11 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.11)

- Any changes to Python scrapers (`src/`), `main.py`, `src/storage/schema.py`, `web/package.json`, or `.github/workflows/`.
- Server-side cursor pagination or separate `/api/jobs` REST endpoint (500-row ISR dataset with client filtering and "Show more" keeps `/jobs` fast, zero-DB-load per click, and 100% Free Tier).
- Blueprint catalog (`/`) or Blueprint reader (`/blueprints/[id]`) redesigns.

## Needs the User (after Build & Review)

1. Review live visual verification of `/jobs` and `/analytics` (desktop + mobile) and explicitly approve `git commit` / `git push` once Stage 03 Review returns `APPROVED` (this will deploy `/jobs` and the updated `/analytics` to Vercel).
