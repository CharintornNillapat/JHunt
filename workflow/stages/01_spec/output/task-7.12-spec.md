# Task 7.12 Spec: Home & Blueprint Reader UX Polish, React #418 Fix & CI Hygiene

## 1. Metadata & References

- **Task ID**: 7.12
- **Date**: 2026-12-03
- **Baseline**: Commit `f6afeef` (`main...origin/main`) **with uncommitted Task 7.11 (`APPROVED`) changes in the working tree** (303 tests passing).
- **Working-Tree Separation (Task 7.11 vs Task 7.12)**:
  - **Task 7.11 files already in working tree (DO NOT revert, commit, or undo Task 7.11 work)**:
    - Untracked: `web/src/app/jobs/page.tsx`, `web/src/components/JobsExplorer.tsx`, `web/src/components/JobsSkeleton.tsx`, `workflow/stages/01_spec/output/task-7.11-spec.md`, `workflow/stages/03_review/output/task-7.11-review.md`
    - Modified (Task 7.11 only, untouched by Task 7.12): `web/src/app/api/revalidate/route.ts`, `web/src/app/sitemap.ts`, `web/src/components/SkillGapMatcher.tsx`, `web/src/lib/market-helpers.ts`, `web/src/lib/skill-gap-types.ts`, `web/src/lib/turso.ts`
    - Shared with Task 7.12 (preserve all Task 7.11 changes, especially `/jobs` link in `Navbar.tsx` and Task 7.11 tests in `tests/test_web_hygiene.py`): `web/src/components/Navbar.tsx`, `tests/test_web_hygiene.py`, `docs/contexts/task-ledger.md`, `workflow/stages/02_build/output/build-report.md`
- **Target paths for Task 7.12 (complete allowed list for Stage 02/03 scope check)**:
  - **Edit**:
    - `web/src/lib/format.ts`
    - `web/src/components/Navbar.tsx`
    - `web/src/app/page.tsx`
    - `web/src/components/BlueprintCatalog.tsx`
    - `web/src/app/blueprints/[id]/page.tsx`
    - `web/src/components/BlueprintReader.tsx`
    - `src/generator/markdown_exporter.py`
    - `.github/workflows/scraper_cron.yml` *(CI workflow Node 24 action upgrade; requires explicit user approval before `git push` per `AGENTS.md`)*
    - `tests/test_web_hygiene.py`
    - `tests/test_generator.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.12 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-ui`, `emil-design-eng`, `impeccable`.

## 2. Goal

Align `/` and `/blueprints/[id]` with the plain-English, job-seeker-focused UX of `/analytics` and `/jobs`, fix the missing DevOps category count bug and React `#418` hydration mismatch on blueprint pages, and clean up Linux CI export paths and Node 24 GitHub Actions versions.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file edited or created in Task 7.12 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Zero new npm or Python dependencies. Do NOT modify `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `src/storage/schema.py`, or `AGENTS.md`. Keep `LLM_PROVIDER=gemini` and `--sources jobthai` in `.github/workflows/scraper_cron.yml`.
- **Plain, Job-Seeker-Friendly English Copy**:
  - Remove debug/internal labels: `OBSIDIAN HUB // V2`, `TECH INGESTION ENGINE`, `Gemini Synthesis`, `Curated Archetype`, `Gemini 3.8 Flash (temperature 0.2)`, `Curated Archetype (Offline Fallback)`, `SPEC IDENTIFIER`, `P95 Staff`, `JHUNT ARCHITECTURE ENGINE`.
  - Keep existing Obsidian design tokens, `font-mono tabular-nums`, accessible focus rings (`focus-visible:ring-2 focus-visible:ring-cyan-400`), `min-h-[44px]` touch targets on mobile, and `motion-reduce:` support.
- **Web Module Rules**:
  - Read `web/AGENTS.md` before editing `web/`.
  - Keep `web/src/lib/format.ts` strictly pure, zero-import, erasable TypeScript so `tests/test_web_hygiene.py` executes it directly in Node v24.
- **Repository Invariants**:
  - Empty env vars treated as unset (`(os.getenv("EXPORT_DIR") or "").strip()`, `(os.getenv("OBSIDIAN_VAULT_PATH") or "").strip()`).
  - Windows `pathlib.Path(r"...")` preserved for `os.name == "nt"`, while POSIX (`os.name != "nt"`) defaults to safe relative `Path("data/exported_blueprints")`.
  - Keep `export const revalidate = 3600;` on `web/src/app/page.tsx` and `export const revalidate = 60;` on `web/src/app/blueprints/[id]/page.tsx`.
  - Keep `PYTHONUNBUFFERED: "1"`, `JHUNT_REQUIRE_TURSO: "1"`, `--sources jobthai`, and no `LLM_PROVIDER: anthropic` in `.github/workflows/scraper_cron.yml`.
  - Hermetic tests: zero outbound network, `pathlib.Path` + `encoding="utf-8"`.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow run|enable|disable`, or `git commit` / `git push` without explicit user approval.

## 4. Current Behavior (Evidence)

1. **Missing `DevOps / Cloud / Platform Engineer` category on `/` (`web/src/components/BlueprintCatalog.tsx:26-55,97-112`)**:
   - `CATEGORIES` only defines `ALL`, `BACKEND`, `DATA_AI`, and `FULLSTACK`. Blueprints with role `"DevOps / Cloud / Platform Engineer"` (e.g. `#60`) match none of the 3 non-All filters, causing `All (9)` while `Backend (4) + Data & ML (2) + Full-Stack (2) = 8`.
2. **Debug jargon, intimidating hero copy, duplicate counter, and unclear labels on `/` and `Navbar`**:
   - `web/src/components/Navbar.tsx:47-49` displays `Obsidian Hub // V2` under `JHunt`.
   - `web/src/app/page.tsx:46,59-62` displays `TECH INGESTION ENGINE` and junior-intimidating copy (`"concurrency race conditions, distributed locking, and financial reconciliation standards"`).
   - `web/src/components/BlueprintCatalog.tsx:136-149` renders two separate counter blocks (`Showing X of Y architecture blueprints` and `Showing X of Y blueprints`), lines `241-243` show an unexplained `/` badge, lines `328-350` display `Gemini Synthesis` / `Curated Archetype` + `#SPEC-XXXX`, and line `418` labels the CTA `Spec View`.
3. **Root causes of `Minified React error #418` (Hydration mismatch) on `/blueprints/56`**:
   - **Root Cause A (`web/src/lib/format.ts:20-26`)**: `formatDate()` calls `d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })` without `timeZone: "UTC"` (and parses SQLite timestamps like `"2026-11-30 18:30:00"` without normalizing to UTC). When Vercel SSR (UTC) and a client browser in Thailand (UTC+7) cross midnight, SSR renders a different calendar date than client hydration, triggering React `#418`.
   - **Root Cause B (`web/src/components/BlueprintReader.tsx:359-382`)**: `ReactMarkdown` overrides `code()` to return `<CodeBlockComponent>` (which renders `<div ...>...<pre><code>...</code></pre></div>`) **without overriding `pre()`**. Fenced code blocks therefore emit invalid nested `<pre><div>...<pre><code>...</code></pre></div></pre>` HTML; the browser HTML parser auto-closes the outer `<pre>` during parsing, producing a client DOM that mismatches React SSR hydration (`#418`).
4. **Duplicate metadata, jargon, broken mobile Copy label, and missing market links on `/blueprints/[id]`**:
   - `web/src/components/BlueprintReader.tsx:284-288` strips YAML frontmatter and `# Title`, but does NOT strip the leading metadata blockquote (`> **Role:** ... > **Provenance:** ...` emitted by `src/generator/markdown_exporter.py:116-120`), duplicating metadata directly below the Hero HUD bar (`lines 640-731`).
   - `web/src/components/BlueprintReader.tsx:706-730` displays internal debug fields `Generation Source: Gemini 3.8 Flash (temperature 0.2)` / `Curated Archetype (Offline Fallback)` and `Spec Identifier: #SPEC-XXXX`, plus `P95 Staff` fallback (`line 702`).
   - `web/src/components/BlueprintReader.tsx:586-587` truncates `Copy Raw Spec` to `Spec` on mobile (`<span className="sm:hidden">Spec</span>`), which obscures that the button copies Markdown.
   - `web/src/components/BlueprintReader.tsx:612-620` shows an unexplained `?` keyboard button in the sub-header toolbar.
   - `web/src/app/blueprints/[id]/page.tsx:27-32` splits JSON-encoded `project.tech_stack` with `.split(",")` instead of `parseTechStack()`.
5. **CI Hygiene issues**:
   - `src/generator/markdown_exporter.py:21-23,169-175` unconditionally falls back to Windows literal `Path(r"C:\Users\MRmar\Desktop\...")` even on Linux CI (`os.name != "nt"`), creating a literal directory named `C:\Users\...` on Ubuntu runners, and does not check `OBSIDIAN_VAULT_PATH`.
   - `.github/workflows/scraper_cron.yml:25,32,47,86` uses Node 20 action versions (`actions/checkout@v4`, `actions/cache/restore@v4`, `actions/cache/save@v4`, `astral-sh/setup-uv@v5`) that emit Node 20 deprecation warnings. Verified via `gh api` that `actions/checkout@v6`, `actions/cache/restore@v5`, `actions/cache/save@v5`, and `astral-sh/setup-uv@v7` all exist, run on `node24`, and support the exact existing inputs (`enable-cache`, `cache-dependency-glob`, `path`, `key`, `restore-keys`).

## 5. Proposed Changes

### 5.1 `web/src/lib/format.ts`

Keep zero imports and strictly erasable TypeScript (directly testable in Node v24):

1. **Deterministic UTC `formatDate(dateStr: string): string`**:
   - If `dateStr` is empty, return `"Recent"`.
   - Normalize SQLite-style `"YYYY-MM-DD HH:MM:SS"` (matching `/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/`) to `"YYYY-MM-DDTHH:MM:SSZ"` so Node and browsers parse the exact same UTC instant.
   - Format with `timeZone: "UTC"`:
     ```ts
     return d.toLocaleDateString("en-US", {
       month: "short",
       day: "numeric",
       year: "numeric",
       timeZone: "UTC",
     });
     ```
2. **Exhaustive Blueprint Role Category Classifier**:
   ```ts
   export type BlueprintCategory = "BACKEND" | "FULLSTACK" | "DATA_AI" | "CLOUD_DEVOPS";

   export function classifyBlueprintCategory(role: string | null | undefined): BlueprintCategory
   ```
   - Checks lowercased `role`:
     1. `devops` | `cloud` | `platform` | `sre` | `infra` -> `"CLOUD_DEVOPS"`
     2. `data` | `ai` | `ml` | `analyst` | `machine learning` | `vision` -> `"DATA_AI"`
     3. `full` | `front` | `web` | `ui` | `mobile` | `flutter` -> `"FULLSTACK"`
     4. Default fallback -> `"BACKEND"` (mutually exclusive and collectively exhaustive, guaranteeing `sum(categoryCounts) === initialProjects.length` always).
3. **Lead Metadata Blockquote Stripper**:
   ```ts
   export function stripBlueprintLeadMetadata(rawMarkdown: string): string
   ```
   - Strips leading YAML frontmatter (`/^---\r?\n[\s\S]*?\r?\n---\r?\n+/`), leading H1 title (`/^# .*\r?\n+/`), and any leading metadata blockquote block whose lines start with `>` and contain `**Role:**`, `**Domain:**`, `**Difficulty:**`, `**Stack:**`, or `**Provenance:**` (so body blockquotes later in the document are preserved).

### 5.2 `web/src/components/Navbar.tsx`

- Preserve all 3 nav links from Task 7.11 (`Blueprints` `/`, `Jobs` `/jobs`, `Market Analytics` `/analytics`).
- Remove the `Obsidian Hub // V2` subtitle span (`lines 47-49`), leaving a clean `JHunt` brand wordmark.

### 5.3 `web/src/app/page.tsx`

- Keep `export const revalidate = 3600;` and `ThreeCanvas`.
- Update `metadata` and Hero copy to welcoming, plain-English job-seeker copy covering all tracks (Backend, Frontend, Full-Stack, Data, AI/ML, DevOps):
  - Badge: `Thailand Junior Tech Projects` (remove `TECH INGESTION ENGINE`).
  - H1: `Portfolio` + gradient `Project Blueprints`.
  - Subtitle: `Practical portfolio projects inspired by real entry-level and junior (0-2 yrs) engineering jobs in Thailand across Backend, Frontend, Full-Stack, Data, AI/ML, and Cloud/DevOps.`

### 5.4 `web/src/components/BlueprintCatalog.tsx`

- Import `classifyBlueprintCategory` and `type BlueprintCategory` from `@/lib/format`.
- Replace `CATEGORIES` with 5 complete tabs:
  - `ALL` (`All`)
  - `BACKEND` (`Backend & Systems`)
  - `FULLSTACK` (`Full-Stack & Frontend`)
  - `DATA_AI` (`Data & AI/ML`)
  - `CLOUD_DEVOPS` (`Cloud & DevOps`)
- Compute `categoryCounts` and `filteredProjects` using `classifyBlueprintCategory(project.role)` so `BACKEND + FULLSTACK + DATA_AI + CLOUD_DEVOPS === ALL` always.
- Deduplicate counter: remove the duplicate `sr-only` counter block (`lines 136-138`) and put `aria-live="polite"` directly on the single visible counter (`Showing X of Y blueprints`).
- Remove the unexplained `<kbd>/</kbd>` badge (`lines 241-243`) from the search box.
- Clean up card badges:
  - Remove `#SPEC-XXXX` hash (`lines 348-350`).
  - Replace `Gemini Synthesis` -> `Market-Based` and `Curated Archetype` -> `Starter Guide` (clean, non-debug labels).
  - Rename CTA `Spec View` (`line 418`) -> `View Blueprint`.

### 5.5 `web/src/app/blueprints/[id]/page.tsx`

- Import `parseTechStack` from `@/lib/format` and use `parseTechStack(project.tech_stack)` in `generateMetadata()` instead of `project.tech_stack.split(",")`.
- Update `description` to plain English (`Portfolio project blueprint for ${project.role} in ${project.domain || "Tech"}. Stack: ...`).

### 5.6 `web/src/components/BlueprintReader.tsx`

1. **Fix React `#418` Hydration Mismatch**:
   - In `ReactMarkdown components`, add `pre({ children }) { return <>{children}</>; }` so fenced code blocks render `<CodeBlockComponent>` cleanly without nested `<pre><div>...<pre>` DOM corruption.
   - `formatDate(project.created_at)` now formats deterministically in UTC via `web/src/lib/format.ts`.
2. **Eliminate Duplicate Metadata & Debug Jargon**:
   - Compute `cleanMarkdown` via `stripBlueprintLeadMetadata(project.spec_markdown || "")`.
   - Consolidate the Hero header (`lines 640-750`) into ONE clean summary block: Role badge, Domain, Difficulty (`project.difficulty || "Junior Friendly"`), UTC date, cleaned Tech Stack pills, and direct action links:
     - **Find Matching Jobs** -> `<Link href={techStack.length > 0 ? `/jobs?skills=${encodeURIComponent(techStack.slice(0, 6).join(","))}` : "/jobs"}>`
     - **Market Analytics** -> `<Link href="/analytics">`
   - Remove the redundant top provenance badges (`Gemini Synthesis` / `Curated Archetype`), remove `Generation Source` (`Gemini 3.8 Flash (temperature 0.2)` / `Curated Archetype (Offline Fallback)`), remove `Spec Identifier` (`#SPEC-XXXX`) from Hero and sub-header, and replace footer `JHUNT ARCHITECTURE ENGINE` with `JHunt Portfolio Blueprint`.
3. **Fix Mobile Toolbar Label & Remove Unclear `?` Button**:
   - Change `Copy Raw Spec` / `Spec` (`lines 586-587`) to `<span className="hidden sm:inline">Copy Markdown</span>` and `<span className="sm:hidden">Copy</span>` with `aria-label="Copy blueprint markdown"`.
   - Remove the `?` keyboard button from the sub-header toolbar (`lines 612-620`) so the mobile/desktop action bar stays clean and self-explanatory (`Share`, `Copy`, `.md`, `Print`).
4. **Junior-Friendly 1-Line Section Explainers**:
   - Add a `SECTION_EXPLAINERS: Record<string, string>` map rendered as a subtle 1-line subtitle directly beneath matching `h2` headings in `ReactMarkdown`:
     - `"system boundary"`: `"What this project includes and where external services start."`
     - `"walking skeleton"`: `"The smallest end-to-end steps to build and run first."`
     - `"contracts"`: `"Key API endpoints, inputs, and outputs your app should guarantee."`
     - `"failure modes & recovery"`: `"Common real-world bugs and how your code should handle them safely."`
     - `"acceptance tests"`: `"Concrete checks to verify your project works before putting it on your resume."`

### 5.7 `src/generator/markdown_exporter.py`

- Add `POSIX_DEFAULT_EXPORT_DIR = Path("data/exported_blueprints")` and helper:
  ```python
  def get_default_export_dir(os_name: Optional[str] = None) -> Path:
      """Returns the Windows vault path on Windows and a safe repo-local path on POSIX/CI."""
      effective_os = os_name if os_name is not None else os.name
      if effective_os == "nt":
          return DEFAULT_EXPORT_DIR
      return POSIX_DEFAULT_EXPORT_DIR
  ```
- In `MarkdownExporter.__init__`:
  - Check in order: explicit `export_dir` arg -> `(os.getenv("EXPORT_DIR") or "").strip()` -> `(os.getenv("OBSIDIAN_VAULT_PATH") or "").strip()` -> `get_default_export_dir()`.

### 5.8 `.github/workflows/scraper_cron.yml`

- Upgrade the 4 Node 20 actions to verified Node 24 versions (keeping all inputs, `--sources jobthai`, `LLM_PROVIDER=gemini` default, `PYTHONUNBUFFERED: "1"`, and `JHUNT_REQUIRE_TURSO: "1"` intact):
  - `actions/checkout@v4` -> `actions/checkout@v6`
  - `actions/cache/restore@v4` -> `actions/cache/restore@v5`
  - `actions/cache/save@v4` -> `actions/cache/save@v5`
  - `astral-sh/setup-uv@v5` -> `astral-sh/setup-uv@v7`
- Note: Keep `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true` or leave intact; wait for explicit user approval before `git push`.

### 5.9 Bookkeeping

- `docs/contexts/task-ledger.md`: preserve Task 7.11 entry; add Task 7.12 entry under Phase 7 and tick `[x]` after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.12 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` results.

## 6. Hermetic Test Plan

Add **9 new hermetic tests** (7 in `tests/test_web_hygiene.py`, 2 in `tests/test_generator.py`), preserving all 303 existing tests untouched (zero network, zero live Turso).

**In `tests/test_web_hygiene.py` (7 new tests)**:

- **Class `TestHomeAndBlueprintUxHygiene`** (4 source tests):
  1. `test_navbar_and_home_remove_debug_jargon_and_keep_jobs_link`: `Navbar.tsx` has no `"Obsidian Hub // V2"` and keeps `href: "/jobs"`; `web/src/app/page.tsx` has no `"TECH INGESTION ENGINE"` or `"distributed locking"`; `BlueprintCatalog.tsx` has no `"Gemini Synthesis"`, `"Curated Archetype"`, or `"Spec View"`, includes `"View Blueprint"` and `"Cloud & DevOps"`.
  2. `test_blueprint_reader_fixes_pre_nesting_and_removes_duplicate_jargon`: `BlueprintReader.tsx` defines a `pre(` override in `ReactMarkdown components`, uses `stripBlueprintLeadMetadata`, has no `"Gemini 3.8 Flash (temperature 0.2)"`, no `"Curated Archetype (Offline Fallback)"`, no `"Spec Identifier"`, no `>Spec<`, and uses `Copy Markdown` / `Copy`.
  3. `test_blueprint_reader_links_to_jobs_and_analytics_with_section_explainers`: `BlueprintReader.tsx` links to `/jobs?skills=` and `/analytics`, and contains plain-English explainers for `system boundary`, `walking skeleton`, `contracts`, and `failure modes & recovery`.
  4. `test_scraper_cron_uses_node24_action_versions_and_jobthai_source`: `.github/workflows/scraper_cron.yml` uses `actions/checkout@v6`, `actions/cache/restore@v5`, `actions/cache/save@v5`, `astral-sh/setup-uv@v7`, and keeps `--sources jobthai`.

- **Class `TestFormatHelpersBehavior`** (3 Node v24 behavioral tests executing `web/src/lib/format.ts` directly):
  5. `test_format_date_uses_utc_deterministically_for_iso_and_sqlite_timestamps`: verifies `"2026-11-30 18:30:00"` and `"2026-11-30T18:30:00Z"` both format as `"Nov 30, 2026"` (immune to local UTC+7 rollover).
  6. `test_classify_blueprint_category_covers_devops_and_all_six_roles`: verifies `"DevOps / Cloud / Platform Engineer"` -> `"CLOUD_DEVOPS"`, `"Backend Engineer"` -> `"BACKEND"`, `"Frontend Engineer"` -> `"FULLSTACK"`, `"Fullstack Engineer"` -> `"FULLSTACK"`, `"Data Engineer / Data Analyst"` -> `"DATA_AI"`, `"AI / ML / Computer Vision Engineer"` -> `"DATA_AI"`, and unknown role -> `"BACKEND"`.
  7. `test_strip_blueprint_lead_metadata_removes_frontmatter_h1_and_lead_blockquote_only`: verifies frontmatter, `# Title`, and leading `> **Role:** ... > **Provenance:** ...` are removed while `## Core Problem` and later body blockquotes (`> Note: ...`) are preserved.

**In `tests/test_generator.py` (2 new tests)**:
  8. `test_get_default_export_dir_uses_posix_safe_path_off_windows`: `get_default_export_dir("posix")` returns `Path("data/exported_blueprints")` (not starting with `C:`), while `get_default_export_dir("nt")` returns `DEFAULT_EXPORT_DIR`.
  9. `test_markdown_exporter_respects_obsidian_vault_path_and_posix_fallback`: with `EXPORT_DIR=""` and `OBSIDIAN_VAULT_PATH=""` under patched `os.name = "posix"`, `MarkdownExporter(db=...)` uses `Path("data/exported_blueprints")`; with `OBSIDIAN_VAULT_PATH` set, it uses that path.

**Proof of failure**: Add the 9 new tests first before editing `web/`, `src/`, or `.github/workflows/`, run `uv run python -m unittest tests.test_web_hygiene tests.test_generator -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES','EXPORT_DIR','OBSIDIAN_VAULT_PATH'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **312 tests** (303 baseline + 9 new), all pass (`OK`), with zero Node v24 tests skipped.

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
uv run python -c "from pathlib import Path; f='web/src/lib/format.ts web/src/components/Navbar.tsx web/src/app/page.tsx web/src/components/BlueprintCatalog.tsx web/src/app/blueprints/[id]/page.tsx web/src/components/BlueprintReader.tsx src/generator/markdown_exporter.py .github/workflows/scraper_cron.yml tests/test_web_hygiene.py tests/test_generator.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.12-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.11 preserved files + Task 7.12 allowlisted files + bookkeeping + spec files appear.
- Every file's `U+2014` count is `0`.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.12)

- Reverting or altering Task 7.11 `/jobs` implementation or `/analytics` redesign.
- Changes to `src/storage/schema.py`, scrapers, or LLM provider selection.

## Needs the User (after Build & Review)

1. Review `.github/workflows/scraper_cron.yml` Node 24 upgrades and live visual verification of `/`, `/jobs`, `/analytics`, and `/blueprints/[id]`, then explicitly approve `git commit` / `git push` covering Task 7.11 and Task 7.12 once Stage 03 Review returns `APPROVED`.
