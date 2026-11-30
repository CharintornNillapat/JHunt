# Task 7.4 Review Report: Pre-Deploy Web Hygiene

- **Task ID**: 7.4
- **Date**: 2026-11-30
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - New: `web/src/lib/site-url.ts`, `tests/test_web_hygiene.py`
  - Modified: `web/src/app/layout.tsx`, `web/src/app/robots.ts`, `web/src/app/sitemap.ts`, `web/src/lib/turso.ts`, `web/.env.example`, `README.md`, `HANDOFF.md` (git-excluded via `.git/info/exclude:10`)
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Status**: **APPROVED**

---

## 1. Executive Summary

Task 7.4 removes the third-party `https://jhunt.vercel.app` fallback from the Next.js metadata and SEO routes via a shared `getSiteUrl()` helper, eliminates Turso database URL interpolation from the startup log in `web/src/lib/turso.ts`, documents `NEXT_PUBLIC_APP_URL` and `REVALIDATE_TOKEN` in `web/.env.example`, aligns `README.md` and `HANDOFF.md` with current code and test counts, and adds 8 hermetic regression tests in `tests/test_web_hygiene.py`. All independent verification gates pass with zero blocking defects.

---

## 2. Deliverables & Invariants Verification

### Step 0: Ignored-Target Check (`git check-ignore -v`)
- Ran `git check-ignore -v` across all 10 target paths.
- 9 paths returned exit code `1` (tracked/not ignored).
- `HANDOFF.md` returned exit code `0`: `.git/info/exclude:10:HANDOFF.md`. Because `git diff` cannot inspect ignored files, `HANDOFF.md` was read in full directly from disk and verified for content and 0 em dashes.

### Scope & Untracked Files
- `git status --porcelain --untracked-files=all` and `git diff --stat` show only allowed target paths, bookkeeping files (`docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`), and stage output (`workflow/stages/01_spec/output/task-7.4-spec.md`).
- No edits to `web/package.json`, `.gitignore`, `.github/workflows/`, or `AGENTS.md`. No unexpected untracked files.

### Deliverable & Invariant Checks
- **`web/src/lib/site-url.ts:1-32`**: Zero imports, erasable TypeScript only, no hosted domain literals. Trims `NEXT_PUBLIC_APP_URL` and `VERCEL_PROJECT_PRODUCTION_URL` so empty/whitespace values count as unset (`AGENTS.md` env invariant). Validates `http:`/`https:` via `new URL()`, warns with a fixed message naming `NEXT_PUBLIC_APP_URL` without echoing its value when invalid (and returns `null` without falling through), and prefixes `https://` for `VERCEL_PROJECT_PRODUCTION_URL`.
- **`web/src/app/layout.tsx:5,25`**: Uses `new URL(getSiteUrl() ?? "http://localhost:3000")` with no other changes.
- **`web/src/app/robots.ts:2,5,13`**: Keeps `rules` unchanged and omits `sitemap` when `getSiteUrl()` returns `null`.
- **`web/src/app/sitemap.ts:3,6-9`**: Calls `getSiteUrl()` first and returns `[]` before calling `getAllProjects()` when `null`; preserves static/project routes and `catch` fallback otherwise.
- **`web/src/lib/turso.ts:51`**: Replaced database URL interpolation with fixed `console.log("[Turso] LibSQL client configured.");` (`AGENTS.md` Security invariant). No other lines modified.
- **`web/.env.example:6-11`**: Adds commented empty `# NEXT_PUBLIC_APP_URL=` and `# REVALIDATE_TOKEN=` with accurate build-time, fallback, and HTTP 500 behavior notes.
- **`README.md:10,16,21,49,59,92,119,216,227`**: Updates all three test counts to `216`, adds HTTP `500` to all three transient error lists, corrects rendering wording to ISR (`/` and `/analytics` 3600 s, blueprint pages 60 s) plus dynamic `/api/skill-gap`, and adds the `web/.env.example` / `NEXT_PUBLIC_APP_URL` note.
- **`HANDOFF.md` (read directly from disk)**: Line 1 em dash replaced with colon (`# JHunt: Handoff`), `Last updated: November 30, 2026`, `Done` updated through Task 7.3.2 (`b6ddb3c`) and uncommitted Task 7.4, closed Item 3 and Next step 6 removed, fallback removal marked fixed in working tree (not committed/deployed), deploy warning updated, herdr/session history preserved. Notes on CI/secrets/Turso token are attributed to `JHunt Ops & Intel audit (2026-11-30)` and Vercel deployment state is explicitly marked not rechecked in Task 7.4.
- **`docs/contexts/task-ledger.md:4,149`**: `Last Updated` set to `2026-11-30` and Task 7.4 checked under Phase 7.

### Root Cause & Test Validity (`tests/test_web_hygiene.py`)
All 8 new tests are standard-library-only, use `pathlib.Path` with `encoding="utf-8"`, make zero external network/DB/API calls, and would fail on the pre-Task-7.4 codebase:
- `test_web_source_has_no_foreign_domain_fallback` (`tests/test_web_hygiene.py:16-23`): depends on removing `jhunt.vercel.app` in `web/src/app/layout.tsx:25`, `web/src/app/robots.ts:5`, and `web/src/app/sitemap.ts:6`.
- `test_metadata_routes_use_shared_site_url_helper` (`tests/test_web_hygiene.py:25-39`): depends on `getSiteUrl` usage and removal of direct `process.env.NEXT_PUBLIC_APP_URL` reads in `web/src/app/layout.tsx:5,25`, `web/src/app/robots.ts:2,5`, and `web/src/app/sitemap.ts:3,6`.
- `test_turso_client_log_omits_database_url` (`tests/test_web_hygiene.py:41-48`): depends on `web/src/lib/turso.ts:51` removing `${url...}` interpolation from `console.log`.
- `TestSiteUrlBehavior` 5 tests (`tests/test_web_hygiene.py:68-152`): assert `web/src/lib/site-url.ts` exists and execute `getSiteUrl(env)` directly in Node.js v24 via temp `.mts`, depending on `web/src/lib/site-url.ts:1-32` for origin normalization, explicit precedence, blank-to-Vercel fallback, unset `null`, and invalid-value `null` without echoing sentinel values to stderr.

---

## 3. Verification & Quality Gates

### Python Hermetic Test Suite
- Cleared `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TURSO_API_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_APP_URL`, and `VERCEL_PROJECT_PRODUCTION_URL` before execution.
- `uv run python -m unittest tests.test_web_hygiene -v`: **8 / 8 passed** in `1.074s` (all 5 `TestSiteUrlBehavior` tests executed on Node v24, none skipped).
- `uv run python -m unittest discover tests`: **216 / 216 passed** in `14.088s` (`OK`, 0 external network calls).

### Next.js Web Build & Lint
- Verified only `web/.env.example` exists in `web/` (no `.env`, `.env.local`, or `.env.production*`).
- `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
- Dual `npm run build` with Turso credentials unset:
  - Build 1 (`NEXT_PUBLIC_APP_URL` unset): compiled cleanly (first invocation hit Next.js 16.4.0's `SecurityFatalError` upgrade nudge as expected for this pinned Next.js version; `web/package.json` left untouched per spec). `.next/server/app/robots.txt.body` contained `User-Agent: * / Allow: / / Disallow: /api/` with no `Sitemap:` line; `.next/server/app/sitemap.xml.body` contained an empty `<urlset>`; `getAllProjects()` was not called for sitemap.
  - Build 2 (`NEXT_PUBLIC_APP_URL=https://example.test`): exited `0`. `.next/server/app/robots.txt.body` contained `Sitemap: https://example.test/sitemap.xml`; `.next/server/app/sitemap.xml.body` contained `https://example.test` and `https://example.test/analytics`.
  - Confirmed `jhunt.vercel.app` is absent from `.next/server/app/robots.txt.body`, `.next/server/app/sitemap.xml.body`, and `.next/server/app/index.html`, and no Turso database URL appeared in build logs.

### Copywriting & antislop Compliance
- Verified **0 em dashes (`U+2014`)** across all 12 touched/spec/report files (`web/src/lib/site-url.ts`, `tests/test_web_hygiene.py`, `web/src/app/layout.tsx`, `web/src/app/robots.ts`, `web/src/app/sitemap.ts`, `web/src/lib/turso.ts`, `web/.env.example`, `README.md`, `HANDOFF.md`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`, `workflow/stages/01_spec/output/task-7.4-spec.md`).

---

## 4. What Was NOT Verified

- Live Vercel deployment, runtime exposure of `VERCEL_PROJECT_PRODUCTION_URL` in the user's Vercel project, and live `/robots.txt` or `/sitemap.xml` HTTP responses.
- Live Turso queries/writes, live Gemini API extraction, Telegram alerts, and GitHub Actions `scraper_cron.yml` execution.
- Next.js 16.4.0 security upgrade (intentionally out of scope for Task 7.4).

---

## 5. Conclusion

**APPROVED.** All Stage 03 independent verification gates, spec requirements, scope checks, and repo invariants passed with zero blocking issues.

**Non-blocking**:
- `README.md:119` - Lists the hermetic suite duration as `14.51s total` while `workflow/stages/02_build/output/build-report.md:83` cites `13.37s total` (both reflect valid local runs; align in a future doc pass if desired).
- `HANDOFF.md:18,22,23,61,65,72,79` - Incorporates `JHunt Ops & Intel audit (2026-11-30)` status notes beyond the narrow edit list in Spec 5.8; because they are explicitly attributed to Ops & Intel and do not claim Task 7.4 rechecked Vercel/CI/Turso, this is non-blocking.

---

## 6. Rule Candidates

None
