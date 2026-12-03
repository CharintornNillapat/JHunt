# Task 7.15.1 Spec: Production P0 WebGL Shader Precision Hotfix, Deep Obsidian Black-Point & Studio Polish

## 1. Metadata & References

- **Task ID**: 7.15.1
- **Date**: 2026-12-03
- **Baseline**: Commit `cde9530` (`main...origin/main`, clean working tree, following Task 7.15). Baseline hermetic test suite: 330 tests passing (`uv run python -m unittest discover tests`).
- **Target paths for Task 7.15.1 (complete allowed list for Stage 02/03 scope check)**:
  - **Edit**:
    - `web/src/components/ThreeCanvas.tsx`
    - `web/src/components/KineticMarquee.tsx`
    - `web/src/components/BlueprintCatalog.tsx`
    - `web/src/components/MagneticCursor.tsx`
    - `web/src/components/Navbar.tsx`
    - `web/src/app/page.tsx`
    - `web/src/app/analytics/page.tsx`
    - `web/src/components/BlueprintReader.tsx`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.15.1 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-human`, `antislop-ui`, `emil-design-eng`, `impeccable`, `surgical-patch`.

## 2. Goal

Fix the P0 WebGL `ShaderMaterial` uniform precision link error (`uPulse`) spamming browser consoles on production, recalibrate the `ThreeCanvas` backdrop and selective `UnrealBloomPass` to render rich linear-space deep obsidian (`#06080F`) instead of washed-out grey fog, and complete Observer's P2 studio polish across `KineticMarquee`, Bento Featured card, `MagneticCursor`, `Navbar` mobile accessibility/clearance, and secondary text contrast.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file edited or created in Task 7.15.1 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Web-only surgical fix: zero new npm or Python dependencies. Do NOT modify `web/package.json`, `web/package-lock.json`, `web/src/lib/turso.ts`, `src/`, `main.py`, `.github/workflows/`, or `AGENTS.md`.
- **GLSL ES 1.00 / 3.00 Safety**:
  - Zero `precision mediump float;` overrides inside Three.js `ShaderMaterial` shaders (let Three.js prepend matching precision to both vertex and fragment shaders).
  - Preserve every existing GLSL safety invariant: all `smoothstep(a, b, x)` have `a < b`, all `pow(base, exp)` clamp via `max(base, 0.0001)`, and preserve `1.0 - smoothstep(0.30, 0.50, dist)` and `0.0001), 3.0)` for existing Task 7.13-7.15 tests.
- **Web & Accessibility Standards**:
  - Read `web/AGENTS.md` before editing `web/`.
  - Keep zero React `#418` hydration mismatch, `prefers-reduced-motion: reduce` safety, `hScroll: false` on mobile, and `>= 4.5:1` contrast on secondary copy.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **P0 Blocking - WebGL Shader Precision Link Error (`web/src/components/ThreeCanvas.tsx:39,149,189,219`)**:
   - `BACKDROP_FRAGMENT_SHADER` (line 39), `DOTS_FRAGMENT_SHADER` (line 149), `ATMOSPHERE_FRAGMENT_SHADER` (line 189), and `CHROMATIC_GRAIN_SHADER.fragmentShader` (line 219) explicitly declare `precision mediump float;`, while Three.js `ShaderMaterial` automatically prepends `precision highp float;` to both vertex and fragment shaders.
   - Because `ATMOSPHERE_VERTEX_SHADER` (line 173) uses `highp` for `uniform float uPulse;` while `ATMOSPHERE_FRAGMENT_SHADER` overrides to `mediump`, WebGL fails shader program linking with `Precisions of uniform 'uPulse' differ between VERTEX and FRAGMENT shaders` and spams `WebGL: INVALID_OPERATION: useProgram: program not valid` every frame, disabling the Fresnel atmosphere shell.
2. **P1 High - Washed-Out Greyish Fog / Raised Black Point (`web/src/components/ThreeCanvas.tsx:116-124,208,575-580`)**:
   - `BACKDROP_FRAGMENT_SHADER` (line 116) authors `baseObsidian = vec3(0.020, 0.027, 0.051)` and `uColorA`/`uColorB` in sRGB values rather than linear-space values. Because `EffectComposer` ends with `OutputPass` (line 582), linear-to-sRGB gamma encoding lifts `0.020 -> 0.168`, `0.027 -> 0.193`, `0.051 -> 0.258` (`#2B3142` dusty grey-purple), and `UnrealBloomPass` threshold `0.68` (line 579) blooms the lifted backdrop silk, washing out secondary text on `/` and `/analytics`.
3. **P2 Studio Polish Gaps**:
   - `web/src/components/KineticMarquee.tsx:66-76`: uses dark `#070a12` bar with hard `from-[#05070d]` edge masks that slice across the aurora.
   - `web/src/components/BlueprintCatalog.tsx:306-423`: the `lg:col-span-2` Featured Bento card renders the same sparse body as 1-column cards, leaving empty vertical space in its lower half.
   - `web/src/components/MagneticCursor.tsx:87-88,136`: ring uses slow `0.18` lerp AND `transition-[width,height,transform] duration-150` (line 136), which fights the per-frame `requestAnimationFrame` `style.transform` and causes sluggish lag during fast sweeps.
   - `web/src/components/Navbar.tsx:48,110-118`: GitHub `<a>` (line 110) has no `aria-label` when `<span className="hidden sm:inline">GitHub</span>` is hidden on mobile, and the top veil `h-20` (`from-[#05070d]/85 via-[#05070d]/35`) lets `"Showing 9 of 9 blueprints"` peek behind the top-left corner of the floating capsule on scroll.
   - Secondary copy contrast is too dim on `web/src/app/page.tsx:129` (`Scroll to explore blueprints`), `web/src/app/analytics/page.tsx:68` (`Explore the most requested skills...`), and `web/src/components/BlueprintReader.tsx:606` (top date).

## 5. Proposed Changes

### 5.1 `web/src/components/ThreeCanvas.tsx`

1. **Remove all 4 `precision mediump float;` declarations**:
   - Delete `precision mediump float;` from `BACKDROP_FRAGMENT_SHADER`, `DOTS_FRAGMENT_SHADER`, `ATMOSPHERE_FRAGMENT_SHADER`, and `CHROMATIC_GRAIN_SHADER.fragmentShader` so Three.js injects identical precision across vertex and fragment shaders (fixes P0 link error permanently).
2. **Calibrate Deep Obsidian Linear Black-Point & Selective Bloom**:
   - In `BACKDROP_FRAGMENT_SHADER`:
     - Replace `baseObsidian = vec3(0.020, 0.027, 0.051)` with true linear-space obsidian `vec3 baseObsidian = vec3(0.0022, 0.0032, 0.0075);` (gamma-encodes via `OutputPass` to rich `#06080F`).
     - Linearize mood colors in shader (`vec3 linA = uColorA * uColorA; vec3 linB = uColorB * uColorB;`) and keep silk/ray/cursor contributions strictly below the bloom threshold:
       - `vec3 silkCol = mix(linB * 0.22, linA * 0.42, ribbon);`
       - `silkCol * (0.20 + crest * 0.48 + uPulse * 0.16) * uAuroraIntensity * uOpacityScale`
       - `mix(linA, vec3(0.68, 0.84, 0.96), 0.30) * rays * 0.24 * uOpacityScale`
       - `linA * cursorInfluence * 0.14 * uOpacityScale`
   - In `UnrealBloomPass` initialization (`lines 575-580`):
     - Raise threshold from `0.68` to **`0.78`** and tune strength to `0.36`, radius to `0.48` so bloom selectively lights bright globe dots, Bangkok beacon, hub data packets, and Fresnel rim without fogging the dark backdrop.
   - In `CHROMATIC_GRAIN_SHADER`: reduce `uGrainAmount` default from `0.025` to `0.016` so dark obsidian stays crisp without dusty grey noise.
   - Keep `scene.fog = new THREE.FogExp2(0x05070d, 0.009)` subtle and keep all existing GLSL `smoothstep` / `pow(max(..., 0.0001))` / `composer.dispose()` invariants intact.

### 5.2 `web/src/components/KineticMarquee.tsx`

- Update outer container to translucent frosted glass (`bg-[#06080f]/45 backdrop-blur-md border-y border-white/10`) and soften left/right fade masks (`from-[#06080f]/65 to-transparent`) so the marquee floats organically over the WebGL aurora.

### 5.3 `web/src/components/BlueprintCatalog.tsx`

- Add a lightweight pure helper inside `BlueprintCatalog.tsx` (`extractProblemExcerpt(specMarkdown: string): string`) that extracts the first concise 1-2 sentence summary (max ~180 chars) from `project.spec_markdown` under `## Core Problem` (skipping frontmatter/headings/blockquotes; falls back cleanly to empty string if absent).
- For the Bento Featured card (`isFeatured = isDefaultAll && index === 0`, `lg:col-span-2`):
  - Render an intentional editorial layout: larger title (`text-lg sm:text-xl`), the concise problem excerpt (`text-xs sm:text-sm text-zinc-300/90 leading-relaxed line-clamp-2 mb-4`), up to 7 tech stack pills (instead of 5), and a compact 3-cell highlight strip (`Track`, `Domain`, `Difficulty`) plus a subtle secondary `Matching Jobs` link (`/jobs?skills=...`) in the card footer next to `View Blueprint` so the 2-column card feels balanced and purposeful with zero DB schema changes.

### 5.4 `web/src/components/MagneticCursor.tsx`

- Increase ring follow lerp factor from `0.18` to **`0.34`** (`lines 87-88`) for crisp, responsive tracking during fast viewport sweeps.
- Remove `transform` from the ring's CSS `transition-[...]` class (`line 136`: change `transition-[width,height,transform]` to `transition-[width,height,background-color,border-color]`) so CSS transitions never fight the 60fps `requestAnimationFrame` `style.transform`.

### 5.5 `web/src/components/Navbar.tsx`

- Add explicit `aria-label="GitHub"` on the GitHub `<a>` link (`line 110`) so mobile screen readers and automated accessibility audits see a valid accessible name when the text span is `hidden sm:inline`.
- Refine the top clearance veil (`line 48`) to `h-24 bg-gradient-to-b from-[#05070d]/95 via-[#05070d]/65 to-transparent backdrop-blur-[2px]` so `"Showing X of Y blueprints"` does not peek awkwardly behind the top-left corner of the floating pill during scroll.

### 5.6 Secondary Copy Contrast Polish (`page.tsx`, `analytics/page.tsx`, `BlueprintReader.tsx`)

- `web/src/app/page.tsx`: update scroll cue (`Scroll to explore blueprints`) from `text-zinc-400` to `text-zinc-200/90`.
- `web/src/app/analytics/page.tsx`: update intro subtitle (`Explore the most requested skills...`) from `text-zinc-400` to `text-zinc-200/90`.
- `web/src/components/BlueprintReader.tsx`: update top published date (`line 606`) from `text-zinc-400` to `text-zinc-200`.

### 5.7 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.15.1 entry under Phase 7 and tick `[x]` after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.15.1 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` results.

## 6. Hermetic Test Plan

Preserve all 330 existing tests untouched and append **4 new hermetic tests** to `tests/test_web_hygiene.py` (total **334 tests**; zero network, zero live Turso).

**Class `TestTask7151HotfixAndPolishHygiene`** (4 source regression tests):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_three_canvas_has_zero_mediump_precision_overrides_in_shaders` | `ThreeCanvas.tsx` contains zero occurrences of `precision mediump float` (preventing Three.js vertex/fragment uniform precision mismatch) | `ThreeCanvas.tsx` currently has 4 `precision mediump float;` declarations (lines 39, 149, 189, 219) |
| `test_three_canvas_uses_linear_obsidian_black_point_and_selective_bloom` | `ThreeCanvas.tsx` does NOT contain sRGB `vec3(0.020, 0.027, 0.051)`, linearizes backdrop colors (`uColorA * uColorA`), and sets `UnrealBloomPass` threshold `>= 0.75` | `ThreeCanvas.tsx` currently uses `vec3(0.020, 0.027, 0.051)` and bloom threshold `0.68` |
| `test_magnetic_cursor_responsive_lerp_and_no_transform_transition_conflict` | `MagneticCursor.tsx` uses follow lerp `>= 0.30` (not `0.18`) and does NOT contain `transition-[width,height,transform]` | `MagneticCursor.tsx` currently uses `* 0.18` and `transition-[width,height,transform]` |
| `test_navbar_github_aria_label_frosted_marquee_featured_card_and_contrast` | `Navbar.tsx` has `aria-label="GitHub"` and `h-24` top veil; `KineticMarquee.tsx` uses `bg-[#06080f]/45` + `border-white/10`; `BlueprintCatalog.tsx` defines `extractProblemExcerpt` for featured Bento card; `page.tsx` and `analytics/page.tsx` use `text-zinc-200/90` on secondary copy | None of these 4 polish updates exist yet |

**Proof of failure**: Add the 4 new tests to `tests/test_web_hygiene.py` first (before editing `web/` files), run `uv run python -m unittest tests.test_web_hygiene -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **334 tests** (330 baseline + 4 new), all pass (`OK`), with zero Node v24 tests skipped.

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
uv run python -c "from pathlib import Path; f='web/src/components/ThreeCanvas.tsx web/src/components/KineticMarquee.tsx web/src/components/BlueprintCatalog.tsx web/src/components/MagneticCursor.tsx web/src/components/Navbar.tsx web/src/app/page.tsx web/src/app/analytics/page.tsx web/src/components/BlueprintReader.tsx tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.15.1-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.15.1 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- `web/package.json` and `web/package-lock.json` are untouched.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.15.1)

- Changes to `web/src/lib/turso.ts`, `web/src/lib/globe-math.ts`, `web/package.json`, `src/`, `main.py`, or `.github/workflows/`.
- Database schema changes or new npm dependencies.

## Needs the User (after Build & Review)

1. Verify zero WebGL console errors and deep obsidian contrast on live Vercel after explicitly approving `git commit` / `git push` once Stage 03 Review returns `APPROVED`.
