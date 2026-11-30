# Task 7.4 Spec: Pre-Deploy Web Hygiene (Site URL Fallback, Database URL Log, Stale Docs)

## 1. Metadata & References

- **Task ID**: 7.4
- **Date**: 2026-11-30
- **Baseline**: commit `b6ddb3c`, clean tree. `uv run python -m unittest discover tests` with credentials blanked: `Ran 208 tests ... OK` (run during Stage 01).
- **Target paths** (the complete allowed list):
  - New: `web/src/lib/site-url.ts`, `tests/test_web_hygiene.py`
  - Edit: `web/src/app/layout.tsx`, `web/src/app/robots.ts`, `web/src/app/sitemap.ts`, `web/src/lib/turso.ts` (the log call at lines 50-53 only), `web/.env.example`, `README.md`, `HANDOFF.md`
  - Bookkeeping: `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Note on `HANDOFF.md`**: it is excluded by `.git/info/exclude:10`, so `git diff` and `git status` cannot show it. The Reviewer must read it in full (03_review Step 0).
- **Skills**: `antislop`, `antislop-code`, `antislop-copywriting`. No visual UI change, so the design skills add no requirements.

## 2. Goal

Make the dashboard safe to deploy by never publishing a domain the user does not own and never logging the database URL, and bring the docs in line with the code.

## 3. Engineering & antislop Protocol Compliance

- Zero U+2014 characters in every touched file. `HANDOFF.md` line 1 has one today: replace it with a colon. The other existing target files have none.
- No new dependency. Do not modify `web/package.json`, `.gitignore`, `.github/workflows/`, or `AGENTS.md`.
- Invariants: an empty or whitespace env var counts as unset; never log secrets or database URLs; tests are hermetic; files are read with `pathlib.Path` and `encoding="utf-8"`.
- Read `web/AGENTS.md` before editing `web/`, and check the metadata, `robots` and `sitemap` guides in `web/node_modules/next/dist/docs/`.
- No Turso, Gemini or Telegram code path changes. No SQL.

## 4. Current Behavior (Evidence)

1. `web/src/app/layout.tsx:24-26`, `web/src/app/robots.ts:4-5` and `web/src/app/sitemap.ts:5-6` use `process.env.NEXT_PUBLIC_APP_URL || "https://jhunt.vercel.app"`. `HANDOFF.md` records that this domain belongs to someone else (not rechecked here). With the variable unset, OpenGraph URLs, the sitemap link in robots and every sitemap entry point there.
2. `web/src/lib/turso.ts:50-53` logs `url?.replace(/\/\/.*@/, "//***@")`. The pattern only masks `user@` credentials. A normal Turso URL has none, so the full database URL is printed. This breaks the AGENTS.md Security invariant.
3. `web/.env.example` lists only `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. The code also reads `NEXT_PUBLIC_APP_URL` and `REVALIDATE_TOKEN` (`web/src/app/api/revalidate/route.ts:7`).
4. `README.md:10` and `README.md:119` say 128 tests, `README.md:216` says 199. The baseline run is 208.
5. `src/extractor/gemini_client.py:136-139` treats HTTP 500 as transient. The README transient lists (Core Capabilities, the mermaid edge `HTTP 429, 502, 503, 504, Timeout`, and "Transient Error Classification") omit 500.
6. The README mermaid node says `Next.js 16 App Router (Dynamic SSR)`. The code sets `revalidate = 3600` in `web/src/app/page.tsx` and `web/src/app/analytics/page.tsx`, and `revalidate = 60` in `web/src/app/blueprints/[id]/page.tsx:6`. Only `/api/skill-gap` is `force-dynamic`. The overview sentence "Next.js server-rendered dashboard" and the stack text must not claim per-request rendering for the cached pages.
7. `HANDOFF.md` still says the ledger ends at Task 6.3 and the last commit is `d3e663b`. The ledger ends at Task 7.3.2 and HEAD is `b6ddb3c`. Its "stale docs" item (AGENTS.md map wording and ledger header date) was closed by Task 7.3.

## 5. Proposed Changes

### 5.1 New `web/src/lib/site-url.ts`

No imports (the Python test loads this file directly in Node). Erasable TypeScript only (no enums, namespaces or parameter properties).

```ts
export function getSiteUrl(
  env: Record<string, string | undefined> = process.env
): string | null
```

Resolution order:
1. `env.NEXT_PUBLIC_APP_URL`, trimmed. If non-empty, it must parse with `new URL()` and use `http:` or `https:`. Return `url.origin` (no trailing slash).
2. If it is non-empty but invalid, `console.warn` a fixed message that names the variable but does not print its value, and return `null`. Do not fall through to step 3: a wrong explicit setting must not be silently replaced.
3. If it is unset, empty or whitespace: use `env.VERCEL_PROJECT_PRODUCTION_URL`, trimmed. It is a bare host, so prefix `https://`, parse it the same way, and return `origin`.
4. Otherwise return `null`. No domain literal for any hosted site may appear in the file.

### 5.2 `web/src/app/layout.tsx`

```ts
metadataBase: new URL(getSiteUrl() ?? "http://localhost:3000"),
```

Import from `@/lib/site-url`. The localhost value is deliberate: it keeps the build working and cannot point to a third party. Change nothing else.

### 5.3 `web/src/app/robots.ts`

Keep `rules` unchanged. Include `sitemap: \`${siteUrl}/sitemap.xml\`` only when `getSiteUrl()` is non-null. When null, omit the key (not an empty string).

### 5.4 `web/src/app/sitemap.ts`

Call `getSiteUrl()` first. If null, return `[]` before calling `getAllProjects()` (sitemap URLs must be absolute and owned). Otherwise keep the current static routes, project routes and `catch` behavior.

### 5.5 `web/src/lib/turso.ts`

Replace lines 51-53 with `console.log("[Turso] LibSQL client configured.");`. No interpolation, no host, no token. Change no other line.

### 5.6 `web/.env.example`

Add commented entries with empty values:
- `NEXT_PUBLIC_APP_URL=`: the public origin of the user's own deployment. If unset, the Vercel production domain is used when available; otherwise the sitemap is empty and robots has no sitemap line. It is read at build time, so redeploy after changing it.
- `REVALIDATE_TOKEN=`: must match the GitHub secret of the same name. Unset makes `/api/revalidate` return 500.

### 5.7 `README.md`

- Update the three test counts (badge, benchmark row, command comment) to the exact count from the Builder's final run. In the benchmark row, use that run's measured time.
- Add 500 to the three transient lists in section 4 item 5. Do not change code.
- Correct the rendering wording from section 4 item 6: ISR for `/` and `/analytics` (3600 s) and blueprint pages (60 s), dynamic for `/api/skill-gap`.
- In "Next.js Web Dashboard", add one short note about `web/.env.example` and `NEXT_PUBLIC_APP_URL`.
- Do not rewrite other sections.

### 5.8 `HANDOFF.md`

Keep the structure. Change only: the line 1 dash; "Last updated"; the Done bullet (Task 7.3.2, `b6ddb3c`, and that Task 7.4 changes sit uncommitted in the working tree); remove the closed item 3 and next step 6; mark the fallback removal in next step 5 and the "Files that fall back to the wrong URL" bullet as fixed in the working tree (not committed, not deployed); reword the "Do not deploy while unset" bullet to describe the new behavior. The herdr bullet and the session history are unverified: leave them. Do not claim CI, Turso or Vercel state was rechecked.

### 5.9 `docs/contexts/task-ledger.md`

Add a Task 7.4 entry under Phase 7 and set "Last Updated" to the build date. Tick the box only when the Verification Plan passes.

## 6. Hermetic Test Plan

New `tests/test_web_hygiene.py`, standard library only. No network, no storage or API client, no `import main`, no sleeps, so no `TURSO_*`, `GEMINI_*` or `TELEGRAM_*` value is ever needed.

**Class `TestWebSourceHygiene`** (always runs):

| Test | Asserts | Fails today because |
|---|---|---|
| `test_web_source_has_no_foreign_domain_fallback` | no `.ts`/`.tsx` file under `web/src` contains `jhunt.vercel.app` | three files contain it |
| `test_metadata_routes_use_shared_site_url_helper` | `layout.tsx`, `robots.ts`, `sitemap.ts` each contain `getSiteUrl` and none contains `process.env.NEXT_PUBLIC_APP_URL` | no helper exists |
| `test_turso_client_log_omits_database_url` | in `web/src/lib/turso.ts`, no match for a `console.*(...)` call containing `${url` or `${rawUrl` (use a DOTALL regex limited to one call, `console\.\w+\([^;]*\$\{(?:url\|rawUrl)\b`; the `\|` is table escaping for `|`) | lines 51-53 interpolate `url` |

**Class `TestSiteUrlBehavior`**: skip with an explicit reason if `node` is absent or its major version is below 24 (CI does not pin Node, and its test step gates the pipeline). Copy `site-url.ts` to `site-url.mts` in a `tempfile.TemporaryDirectory` (this avoids the CommonJS default of `web/package.json`), then run `node` with `subprocess.run([...], timeout=30, encoding="utf-8")`, importing it through a `file://` URI and printing `JSON.stringify(getSiteUrl(env))` for an env object passed as a JSON argument. Always pass an explicit env object. Assert the source file exists, so the tests fail (not error silently or skip) on the old code.

| Test | Input | Expected |
|---|---|---|
| `test_explicit_app_url_is_normalized` | `{"NEXT_PUBLIC_APP_URL": " https://example.test/ "}` | `"https://example.test"` |
| `test_explicit_app_url_wins_over_vercel` | both set | the explicit origin |
| `test_blank_app_url_uses_vercel_production_host` | app URL `""` and `"   "`, Vercel `my-app.example.test` | `"https://my-app.example.test"` |
| `test_unset_returns_null` | `{}` and both blank | `null` |
| `test_invalid_app_url_returns_null_without_echoing_value` | `"not-a-url-sentinel"` and `"ftp://sentinel.test"`, Vercel also set | `null`; `sentinel` absent from stderr; parse only the last stdout line as JSON |

**Proof of failure**: add the test file first, run `uv run python -m unittest tests.test_web_hygiene -v`, and paste the failing lines into the build report. On the old code the three source tests fail on their assertions and the behavior tests fail on the missing file. On this machine (`node -v` = v24.19.0) the behavior tests must run, not skip.

## 7. Verification Plan (PowerShell)

```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```

Expected: 216 tests (208 + 8 new), all pass. `main.py` loads the root `.env`; existing tests are responsible for blanking or mocking. Do not edit `.env`.

Web checks. First confirm that no `web/.env`, `web/.env.local` or `web/.env.production*` file exists (none did at Stage 01), so the build cannot reach Turso. If one exists, stop and report. Do not open or print it. Only one agent may build at a time (shared `web/.next`).

```powershell
cd web; npm run lint; npm run build
Get-Content .next\server\app\robots.txt.body; Get-Content .next\server\app\sitemap.xml.body
$env:NEXT_PUBLIC_APP_URL='https://example.test'; npm run build
Get-Content .next\server\app\robots.txt.body; Get-Content .next\server\app\sitemap.xml.body
Remove-Item Env:NEXT_PUBLIC_APP_URL; cd ..
```

Expected: first build has no `Sitemap:` line and no `<url>` entry; second build has `Sitemap: https://example.test/sitemap.xml` and two static URLs on `example.test`. If the `.body` paths differ in this Next version, locate the generated files and report the real paths. Neither output contains `jhunt.vercel.app`.

Scope and dash checks:

```powershell
git diff --stat
git status --porcelain --untracked-files=all
uv run python -c "from pathlib import Path; f='web/src/lib/site-url.ts tests/test_web_hygiene.py web/src/app/layout.tsx web/src/app/robots.ts web/src/app/sitemap.ts web/src/lib/turso.ts web/.env.example README.md HANDOFF.md docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.4-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```

Every count must be 0. No `git add`, commit or push.

## Out of Scope (found at Stage 01, not to be changed here)

- `sitemap.ts` has no `revalidate`, and `/api/revalidate` does not revalidate `/sitemap.xml`, so new blueprints are likely missing from the sitemap until redeploy (inferred from code, not tested).
- `gemini_client.py:101-110` and `:142-163` classify errors without a status code by matching digits in `str(err)` (word-bounded, covered by existing tests). `is_deadline_or_timeout_error` can also reach that match when a non-504 code is present. This conflicts with the wording of the AGENTS.md LLM invariant and needs its own task.
- Other `console.error(..., err)` calls in `web/src/lib/turso.ts` print raw error objects. Whether a libSQL error can contain the database URL was not tested.
- `/api/revalidate` compares the token with `!==` and returns the raw error message on failure.
- Root `package.json` depends on the Turso MCP server packages and has a README blob as its description.
- `web/README.md` is still the `create-next-app` template.

## Needs the User (not part of this task)

1. Review and approve commit and push of the working tree.
2. Create the Vercel project, then set `NEXT_PUBLIC_APP_URL` (or rely on the Vercel production domain: availability of `VERCEL_PROJECT_PRODUCTION_URL` depends on Vercel system environment variables being exposed, not verified), `TURSO_DATABASE_URL`, a read-only `TURSO_AUTH_TOKEN`, and `REVALIDATE_TOKEN`.
3. Add GitHub secrets `SITE_URL` and `REVALIDATE_TOKEN`.
4. Create a read-only Turso token for inspection (`TURSO_READONLY_TOKEN`).
5. Enable `scraper_cron.yml` (writes to production, sends Telegram messages, spends Gemini quota).
