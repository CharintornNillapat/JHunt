# Build Report: Task 7.12 - Home & Blueprint Reader UX Polish, React #418 Fix & CI Hygiene

## Summary
- **Task ID**: 7.12
- **Status**: BUILT
- **Spec**: `workflow/stages/01_spec/output/task-7.12-spec.md`
- **Target**: Polish `/` and `/blueprints/[id]` with plain-English junior-friendly copy, fix the missing `DevOps / Cloud / Platform Engineer` category count on `/`, eliminate both root causes of React `#418` hydration mismatches (UTC `formatDate` normalization and `ReactMarkdown` nested `<pre>`), strip duplicate lead metadata blockquotes and debug jargon, add POSIX safe default export pathing in `MarkdownExporter`, and upgrade `.github/workflows/scraper_cron.yml` to Node 24 actions while preserving all Task 7.11 (`/jobs` & `Check Your Stack`) changes in the working tree.

---

## 1. Deliverables & Modified Files (Task 7.12 Allowlist; Task 7.11 Preserved)

### 1.1 `web/src/lib/format.ts` (Edited)
- Updated `formatDate()` to normalize SQLite timestamps (`YYYY-MM-DD HH:MM:SS`) to UTC ISO strings and format with `timeZone: "UTC"`, preventing UTC vs UTC+7 hydration mismatches.
- Added mutually exclusive, collectively exhaustive `BlueprintCategory` + `classifyBlueprintCategory()` covering `CLOUD_DEVOPS`, `DATA_AI`, `FULLSTACK`, and `BACKEND` fallback.
- Added `stripBlueprintLeadMetadata()` to remove YAML frontmatter, initial `# Title`, and lead metadata blockquotes (`> **Role:** ... > **Provenance:** ...`) while keeping body blockquotes intact.

### 1.2 `web/src/components/Navbar.tsx`, `web/src/app/page.tsx`, & `web/src/components/BlueprintCatalog.tsx` (Edited)
- Removed `Obsidian Hub // V2` from `web/src/components/Navbar.tsx` while keeping all 3 Task 7.11 navigation items (`Blueprints`, `Jobs`, `Market Analytics`).
- Updated `web/src/app/page.tsx` badge (`Thailand Junior Tech Projects`), heading (`Portfolio Project Blueprints`), and plain-English subtitle covering Backend, Frontend, Full-Stack, Data, AI/ML, and Cloud/DevOps.
- Updated `web/src/components/BlueprintCatalog.tsx` to include `Cloud & DevOps` via `classifyBlueprintCategory()`, consolidate the single visible `aria-live` counter, remove `/` kbd hint and `#SPEC-XXXX` debug IDs, replace `Gemini Synthesis` / `Curated Archetype` with `Market-Based` / `Starter Guide`, and rename CTA `Spec View` to `View Blueprint`.

### 1.3 `web/src/app/blueprints/[id]/page.tsx` & `web/src/components/BlueprintReader.tsx` (Edited)
- Updated `generateMetadata()` in `web/src/app/blueprints/[id]/page.tsx` to parse `project.tech_stack` with `parseTechStack()` and use plain-English metadata copy.
- Fixed React `#418` nested `<pre>` in `web/src/components/BlueprintReader.tsx` by overriding `pre({ children }) { return <>{children}</>; }`.
- Removed duplicate lead metadata blockquotes via `stripBlueprintLeadMetadata()`, consolidated top summary into one block (`Target Role`, `Domain`, `Difficulty`, `Published`), removed `Generation Source` / `Spec Identifier` / `P95 Staff` / `JHUNT ARCHITECTURE ENGINE`, removed the `?` shortcut button/modal, updated mobile copy label (`Copy` / `Copy Markdown`), added 1-line `SECTION_EXPLAINERS`, and added direct links to `/jobs?skills=...` (`Find Matching Jobs`) and `/analytics` (`Market Analytics`).

### 1.4 `src/generator/markdown_exporter.py` & `.github/workflows/scraper_cron.yml` (Edited)
- Added `POSIX_DEFAULT_EXPORT_DIR = Path("data/exported_blueprints")` and `get_default_export_dir()` returning `DEFAULT_EXPORT_DIR` on Windows and `Path("data/exported_blueprints")` on POSIX; updated `MarkdownExporter.__init__` to resolve `export_dir` -> `EXPORT_DIR` -> `OBSIDIAN_VAULT_PATH` -> `get_default_export_dir()`.
- Upgraded `.github/workflows/scraper_cron.yml` Node 20 actions to `actions/checkout@v6`, `actions/cache/restore@v5`, `actions/cache/save@v5`, and `astral-sh/setup-uv@v7`, keeping `--sources jobthai`, `LLM_PROVIDER=gemini` default, `PYTHONUNBUFFERED: "1"`, and `JHUNT_REQUIRE_TURSO: "1"`.

### 1.5 Tests & Bookkeeping
- Added 7 hermetic tests (`TestHomeAndBlueprintUxHygiene`, `TestFormatHelpersBehavior`) in `tests/test_web_hygiene.py` (preserving all Task 7.11 tests).
- Added 2 hermetic tests (`test_get_default_export_dir_uses_posix_safe_path_off_windows`, `test_markdown_exporter_respects_obsidian_vault_path_and_posix_fallback`) in `tests/test_generator.py`.
- Updated `docs/contexts/task-ledger.md` with Task 7.12 while preserving Task 7.11, and wrote this build report.

---

## 2. Proof of Failure (Test-First Baseline)

Ran `uv run python -m unittest tests.test_web_hygiene tests.test_generator -v` after adding the 9 new tests and before editing implementation files:

```text
ERROR: test_get_default_export_dir_uses_posix_safe_path_off_windows (tests.test_generator.TestMarkdownExporterAndTemplate.test_get_default_export_dir_uses_posix_safe_path_off_windows)
FAIL: test_classify_blueprint_category_covers_devops_and_all_six_roles (tests.test_web_hygiene.TestFormatHelpersBehavior.test_classify_blueprint_category_covers_devops_and_all_six_roles)
FAIL: test_format_date_uses_utc_deterministically_for_iso_and_sqlite_timestamps (tests.test_web_hygiene.TestFormatHelpersBehavior.test_format_date_uses_utc_deterministically_for_iso_and_sqlite_timestamps)
FAIL: test_strip_blueprint_lead_metadata_removes_frontmatter_h1_and_lead_blockquote_only (tests.test_web_hygiene.TestFormatHelpersBehavior.test_strip_blueprint_lead_metadata_removes_frontmatter_h1_and_lead_blockquote_only)
FAIL: test_blueprint_reader_fixes_pre_nesting_and_removes_duplicate_jargon (tests.test_web_hygiene.TestHomeAndBlueprintUxHygiene.test_blueprint_reader_fixes_pre_nesting_and_removes_duplicate_jargon)
FAIL: test_blueprint_reader_links_to_jobs_and_analytics_with_section_explainers (tests.test_web_hygiene.TestHomeAndBlueprintUxHygiene.test_blueprint_reader_links_to_jobs_and_analytics_with_section_explainers)
FAIL: test_navbar_and_home_remove_debug_jargon_and_keep_jobs_link (tests.test_web_hygiene.TestHomeAndBlueprintUxHygiene.test_navbar_and_home_remove_debug_jargon_and_keep_jobs_link)
FAIL: test_scraper_cron_uses_node24_action_versions_and_jobthai_source (tests.test_web_hygiene.TestHomeAndBlueprintUxHygiene.test_scraper_cron_uses_node24_action_versions_and_jobthai_source)
FAIL: test_markdown_exporter_respects_obsidian_vault_path_and_posix_fallback (tests.test_generator.TestMarkdownExporterAndTemplate.test_markdown_exporter_respects_obsidian_vault_path_and_posix_fallback)
Ran 82 tests in 7.273s
FAILED (failures=8, errors=1)
```

---

## 3. Verification Results

- **Full Python & Node v24 Hermetic Suite** (`TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH` unset; zero network):
  - `uv run python -m unittest discover tests`: **312/312 tests passed** (`OK`, zero Node v24 skips).
  - `uv run python -m unittest tests.test_web_hygiene tests.test_generator -v`: **82/82 tests passed** (`OK`).
- **Next.js Lint & Production Build** (`web/` with only `.env.example` present, Turso/URL/revalidate env vars unset):
  - `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
  - `cd web; npm run build`: exited `0` (TypeScript check and 10/10 routes built cleanly).
- **Hygiene & Scope Checks**:
  - `U+2014` em-dash count across all 12 Task 7.12 allowlisted files plus `workflow/stages/01_spec/output/task-7.12-spec.md`: **0**.
  - `git status --porcelain --untracked-files=all` preserves all Task 7.11 (`APPROVED`) files plus Task 7.12 allowlisted files only.

## 4. Not Verified (Out of Scope / Environment Boundaries)
- Live browser visual verification on Vercel (`/`, `/jobs`, `/analytics`, `/blueprints/[id]`) and live GitHub Actions workflow execution on Ubuntu runner (no live Turso writes, `git commit`, `git push`, or `gh workflow` executed in Stage 02).
