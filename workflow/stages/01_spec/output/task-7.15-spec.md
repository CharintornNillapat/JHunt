# Task 7.15 Spec: Studio-Grade Visual Overhaul (Bloom/Chromatic Post-Processing, Mouse Repulsion, UI-WebGL Pulse Bus, Magnetic Cursor, Editorial Hero & Bento Grid)

## 1. Metadata & References

- **Task ID**: 7.15
- **Date**: 2026-12-03
- **Baseline**: Commit `a7be7b2` (`main...origin/main`, clean working tree, following Task 7.14). Baseline hermetic test suite: 324 tests passing (`uv run python -m unittest discover tests`, including 68 tests in `tests/test_web_hygiene.py`).
- **Post-Processing Availability Check**: Verified `EffectComposer.js`, `RenderPass.js`, `UnrealBloomPass.js`, `ShaderPass.js`, and `OutputPass.js` are already bundled inside `web/node_modules/three/examples/jsm/postprocessing/` (zero new npm packages needed).
- **Target paths for Task 7.15 (complete allowed list for Stage 02/03 scope check)**:
  - **New**:
    - `web/src/lib/webgl-events.ts`
    - `web/src/components/MagneticCursor.tsx`
    - `web/src/components/KineticMarquee.tsx`
    - `web/src/components/RouteTransition.tsx`
  - **Edit**:
    - `web/src/lib/globe-math.ts`
    - `web/src/components/ThreeCanvas.tsx`
    - `web/src/components/SpotlightCard.tsx`
    - `web/src/components/Navbar.tsx`
    - `web/src/components/BlueprintCatalog.tsx`
    - `web/src/components/SkillGapMatcher.tsx`
    - `web/src/app/layout.tsx`
    - `web/src/app/page.tsx`
    - `web/src/app/globals.css`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.15 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-human`, `antislop-layoutmobile`, `antislop-ui`, `emil-design-eng`, `impeccable`, `animation-performance`.

## 2. Goal

Deliver a cohesive studio-grade visual and kinetic overhaul across all 8 Observer audit findings: selective WebGL Bloom + Chromatic Aberration + Film Grain post-processing, vertex-displaced Fresnel shell, mouse-repelling particle swarm, UI-to-WebGL pulse bus, distinct route moods, magnetic custom cursor + CTAs, editorial display hero + live kinetic marquee, tactile `±6.5deg` Bento glass cards with iridescent conic borders, route transition veil, and floating-navbar scroll overlap fix with zero new npm dependencies.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.15 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Web-only change using existing `three ^0.186.1` (including `three/examples/jsm/postprocessing/*`) and Tailwind CSS v4. Zero new npm or Python dependencies (do NOT install `lenis`, `postprocessing`, or any package; do NOT modify `web/package.json`, `web/package-lock.json`, `src/`, `main.py`, `.github/workflows/`, or `AGENTS.md`). Zero external texture/image CDN loads.
- **GLSL ES 1.00 / 3.00 Strict Safety**:
  - Every `smoothstep(edge0, edge1, x)` call MUST strictly have `edge0 < edge1`.
  - Every `pow(base, exp)` call MUST clamp the base via `pow(max(base, 0.0001), exp)`.
  - Preserve `1.0 - smoothstep(0.30, 0.50, dist)` and `0.0001), 3.0)` inside `ThreeCanvas.tsx` (preserving Task 7.13/7.14 shader tests).
  - Wrap both `new THREE.WebGLRenderer(...)` and `EffectComposer` initialization in `try/catch` so failure degrades safely to direct `renderer.render(scene, camera)` or silent no-op without console errors.
  - Dispose all geometries, materials, `EffectComposer`, `UnrealBloomPass`, `ShaderPass`, `OutputPass`, listeners, observers, and `WebGLRenderer` (`dispose()` + `forceContextLoss()`) on unmount.
- **Hydration, Motion & Print Safety**:
  - Read `web/AGENTS.md` before editing `web/`.
  - `MagneticCursor`, `KineticMarquee`, `RouteTransition`, and `SpotlightCard` MUST be SSR-safe with zero React `#418` hydration mismatch (`MagneticCursor` returns `null` until mounted on fine-pointer non-reduced-motion devices).
  - Respect `prefers-reduced-motion: reduce` everywhere (1 static WebGL frame, no marquee scroll, no 3D tilt, no cursor morph, instant route transition).
  - Zero horizontal overflow (`hScroll: false`) on mobile and desktop; `@media print` hides `canvas` and custom cursor; keep text contrast `>= 4.5:1`.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **Hero scrim wall & harsh divider hide the WebGL canvas (`web/src/app/page.tsx:28-32`)**:
   - Line 28 puts `border-b border-white/[0.06]` at `78vh`, creating a visible horizontal seam, and line 30 paints `from-[#05070d]/85 via-[#05070d]/45` across the left half, dimming the WebGL scene behind an 85% dark curtain.
2. **Flat WebGL output with no post-processing, no particle repulsion, and no UI pulse bridge (`web/src/components/ThreeCanvas.tsx`)**:
   - Renders directly with `renderer.render(scene, camera)` without `EffectComposer` / `UnrealBloomPass` / Chromatic Aberration `ShaderPass` / Film Grain; Fresnel shell is static without vertex displacement; dust motes do not repel from the cursor; UI interactions (card hover, skill selection) do not trigger WebGL impulses.
3. **Subtle card tilt (`±2.5deg` measured at `0.33deg`), faint spotlight, and uniform 3x3 grid (`web/src/components/SpotlightCard.tsx:15,37-40,85`, `web/src/components/BlueprintCatalog.tsx:288-303`)**:
   - `SpotlightCard` uses `spotlightColor = "rgba(6, 182, 212, 0.14)"`, `160px` circle, `±2.5deg` tilt, `translateY(-2px)`, and a static border sheen (`0.14`), making hover response barely noticeable.
   - `BlueprintCatalog` renders a flat 3x3 grid with identical card widths and no Bento featured rhythm.
4. **No custom magnetic cursor, no editorial display hero/marquee, no route transition, and floating navbar overlap (`web/src/components/Navbar.tsx:46`, `web/src/app/page.tsx:98`)**:
   - Scrolling down `/` lets the `All` filter bar peek behind the top-left `top-3` gap of the floating pill navbar; there is no `scroll-mt-24` clearance on `#catalog`, no `MagneticCursor`, no `KineticMarquee`, and no `RouteTransition`.

## 5. Proposed Changes

### 5.1 New `web/src/lib/webgl-events.ts`

Lightweight, SSR-safe `CustomEvent` bus for UI -> WebGL interactivity:

```ts
export const JHUNT_WEBGL_PULSE_EVENT = "jhunt:webgl-pulse";

export type WebGLPulseKind =
  | "card-hover"
  | "skill-change"
  | "cta-hover"
  | "route-change"
  | "filter-change";

export interface WebGLPulseDetail {
  kind: WebGLPulseKind;
  intensity: number;
  count?: number;
}

export function dispatchWebGLPulse(detail: WebGLPulseDetail): void
```
- Guards `if (typeof window === "undefined") return;`, clamps `intensity` to `[0.1, 1.0]`, and dispatches `new CustomEvent<WebGLPulseDetail>(JHUNT_WEBGL_PULSE_EVENT, { detail })`.

### 5.2 `web/src/lib/globe-math.ts`

Preserve all existing exports and test contracts, and enhance route mood distinction in `getRouteMood(pathname)`:
- `"home"` (`/`): Cyan + Electric Violet (`primaryRgb: [0.13, 0.83, 0.93]`, `secondaryRgb: [0.55, 0.36, 0.96]`, `globeOpacity: 1.0`, `auroraIntensity: 1.0`, `rayIntensity: 0.95`, `motionScale: 1.0`).
- `"jobs"` (`/jobs`): Emerald + Cyan (`primaryRgb: [0.06, 0.78, 0.54]`, `secondaryRgb: [0.13, 0.83, 0.93]`, `globeOpacity: 0.82`, `auroraIntensity: 0.88`, `rayIntensity: 0.70`, `motionScale: 0.82`).
- `"analytics"` (`/analytics`): Indigo + Warm Amber (`primaryRgb: [0.39, 0.40, 0.95]`, `secondaryRgb: [0.96, 0.62, 0.04]`, `globeOpacity: 0.86`, `auroraIntensity: 0.92`, `rayIntensity: 0.78`, `motionScale: 0.88`).
- `"blueprint"` (`/blueprints/...`): Calm Deep Sapphire (`primaryRgb: [0.08, 0.36, 0.62]`, `secondaryRgb: [0.18, 0.24, 0.54]`, `globeOpacity: 0.36`, `auroraIntensity: 0.50`, `rayIntensity: 0.30`, `motionScale: 0.42`).
- Keep `computeScrollCameraRig` behavior and clamping contracts intact, expanding subtle ring/orbit spread (`orbitSpread` optional or derived from `scrollProgress`) as the user scrolls toward the catalog.

### 5.3 `web/src/components/ThreeCanvas.tsx`

Upgrade the persistent full-viewport WebGL stage:

1. **Post-Processing Pipeline (`EffectComposer` + `RenderPass` + `UnrealBloomPass` + Chromatic/Grain `ShaderPass` + `OutputPass`)**:
   - Import from `three/examples/jsm/postprocessing/EffectComposer.js`, `RenderPass.js`, `UnrealBloomPass.js`, `ShaderPass.js`, and `OutputPass.js`.
   - Initialize inside `try/catch` with `UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.55, 0.68)` (selective bloom on bright dots, Bangkok beacon, data packets, and Fresnel rim without washing out UI text).
   - Add custom `ShaderPass` applying subtle radial Chromatic Aberration (`uChromaStrength`, boosted slightly by mouse velocity `uMouseVel` and `uPulse`) and animated ~2.5% film grain (`uGrainTime`, `uGrainAmount: 0.025`).
   - Finish with `OutputPass()`. Update `composer.setSize(newW, newH)` inside `ResizeObserver` and fall back to `renderer.render(scene, camera)` if composer setup fails.
   - Dispose `composer`, `bloomPass`, `chromaPass`, `outputPass` on unmount.
2. **Living Vertex-Displaced Fresnel Shell & Enhanced Background Shader**:
   - Add smooth 3D sinusoidal vertex displacement (`uTime`, `uPulse`) to `ATMOSPHERE_VERTEX_SHADER` so the crystalline shell gently breathes; keep `pow(max(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 0.0001), 3.0)` in `ATMOSPHERE_FRAGMENT_SHADER`.
   - Boost volumetric god-rays visibility and fluid energy distortion in the full-screen background quad (`uMouse`, `uMouseVel`, `uScroll`, `uPulse`, `uColorA`, `uColorB`, `uRayIntensity`, `uRayAngle`) while keeping every `smoothstep(a, b, x)` strictly `a < b` and every `pow` clamped via `max(..., 0.0001)`.
3. **Interactive Mouse-Repelling Particle Swarm**:
   - ~160 particles on Desktop / ~60 on Mobile distributed around the viewport; each frame project mouse coordinates into world plane and apply smooth radial repulsion + orbital swirl + spring restoration so particles visibly part around the cursor.
4. **UI -> WebGL Pulse Listener**:
   - Listen to `JHUNT_WEBGL_PULSE_EVENT` on `window`: boost `targetPulse` (decays smoothly toward `0`), momentarily kick bloom strength, chromatic aberration, and orbital velocity; on `kind === "skill-change"` with `count`, scale constellation accent glow on `/analytics`.
   - Clean up listener on unmount.

### 5.4 New `web/src/components/MagneticCursor.tsx`, `KineticMarquee.tsx`, `RouteTransition.tsx`

1. **`web/src/components/MagneticCursor.tsx`** (`"use client"`):
   - Renders `null` on SSR and on touch / `prefers-reduced-motion` devices (only activates inside `useEffect` when `window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches`).
   - Tracks pointer via passive `pointermove`: renders an inner cyan core dot + damped lerp outer ring (`z-[70] pointer-events-none fixed inset-0 print:hidden`) that morphs into a crisp label pill (`VIEW` / `OPEN` / `EXPLORE`) when hovering elements with `data-cursor="..."`.
   - Applies smooth magnetic pull (`±9px`) to elements marked with `data-magnetic` on pointer move and resets to `0,0` on pointer leave.
2. **`web/src/components/KineticMarquee.tsx`** (`"use client"`):
   - Accepts `{ items: string[] }` (real skills/tracks extracted from server projects on `/`).
   - Dual-track seamless infinite horizontal marquee (`animate-marquee` CSS `@keyframes` in `globals.css`, paused on hover, `motion-reduce:animate-none`), with clamped scroll-velocity skew (`±3deg`) via passive scroll listener, zero horizontal page overflow (`overflow-hidden`).
3. **`web/src/components/RouteTransition.tsx`** (`"use client"`):
   - Wraps `{children}` in `layout.tsx`, tracks `usePathname()`, triggers a crisp ~220ms blur/opacity reveal transition on route change (compositor-only, instant under `prefers-reduced-motion`), and dispatches `dispatchWebGLPulse({ kind: "route-change", intensity: 0.55 })`.

### 5.5 `web/src/components/SpotlightCard.tsx`

- Upgrade pointer-only 3D tilt from `±2.5deg` to **`±6.5deg`** (`rx = -normY * 6.5`, `ry = normX * 6.5`, `perspective(800px)`) with **`translateY(-6px)`** lift on hover (disabled on non-mouse pointers and `prefers-reduced-motion`).
- Boost spotlight visibility: default `spotlightColor = "rgba(34, 211, 238, 0.28)"` with `280px` primary glow + `360px` outer glow.
- Add animated iridescent conic border sheen (`iridescent-border` class in `globals.css`) on hover while maintaining `bg-[#0a0c12]/62 backdrop-blur-xl` and `>= 4.5:1` text contrast.
- Dispatch throttled `dispatchWebGLPulse({ kind: "card-hover", intensity: 0.4 })` on mouse enter.

### 5.6 `web/src/app/page.tsx`, `BlueprintCatalog.tsx`, `SkillGapMatcher.tsx`, `Navbar.tsx`, `layout.tsx`, `globals.css`

- **`web/src/app/layout.tsx`**: Mount `<MagneticCursor />` alongside `<GlobalWebGLStage />` and `<Navbar />`, and wrap `{children}` inside `<RouteTransition>{children}</RouteTransition>`.
- **`web/src/components/Navbar.tsx`**: Add a subtle top backdrop clearance veil (`fixed top-0 inset-x-0 h-20 bg-gradient-to-b from-[#05070d]/85 via-[#05070d]/35 to-transparent pointer-events-none z-40 print:hidden`) behind the `sticky top-3 z-50` floating pill so scrolling content never peeks awkwardly through the top-left corner gap of the floating navbar.
- **`web/src/app/page.tsx`**:
  - Remove `border-b` and opaque `from-[#05070d]/85 via-[#05070d]/45` scrim on hero `<section>`; replace with a soft localized radial vignette (`z-[5]`, `bg-[radial-gradient(ellipse_at_22%_46%,rgba(5,7,13,0.52)_0%,rgba(5,7,13,0.16)_46%,transparent_74%)]`) keeping `isolate` on `<section>` so the 3D globe and god-rays shine unobstructed.
  - Upgrade Hero H1 to editorial display scale (`text-[clamp(3.2rem,7.5vw,5.75rem)] tracking-[-0.04em] leading-[0.98]`) with outline-stroke display word (`hero-stroke-text`) and masked line reveal (`hero-reveal-line`).
  - Add `data-magnetic` and `data-cursor="EXPLORE"` / `data-cursor="OPEN"` on primary Hero CTAs.
  - Derive real skill/track tokens from `projects` and render `<KineticMarquee items={marqueeItems} />` between Hero and `<main id="catalog" className="scroll-mt-24 ...">`.
- **`web/src/components/BlueprintCatalog.tsx`**:
  - Implement **Bento Rhythm Grid**: when `selectedCategory === "ALL" && !searchQuery && !selectedTech`, the first blueprint card (`index === 0`) spans 2 columns on `lg:` (`lg:col-span-2`) as a Featured Blueprint card with a subtle `Featured` badge.
  - Add `data-cursor="VIEW"` on blueprint cards and dispatch `dispatchWebGLPulse({ kind: "filter-change", intensity: 0.45 })` on category/tech filter changes.
- **`web/src/components/SkillGapMatcher.tsx`**:
  - Dispatch `dispatchWebGLPulse({ kind: "skill-change", intensity: Math.min(1, 0.35 + selectedSkills.length * 0.12), count: selectedSkills.length })` whenever `selectedSkills` changes (after initial mount) so `/analytics` constellation pulses in sync with Check Your Stack.
- **`web/src/app/globals.css`**:
  - Add `@keyframes marquee-scroll`, `@keyframes hero-line-reveal`, `@keyframes iridescent-spin`, `.hero-stroke-text`, `.hero-reveal-line`, `.iridescent-border`, and `@media print` hide rule for `[data-custom-cursor]` alongside `canvas`.

### 5.7 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.15 entry under Phase 7 and tick `[x]` after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.15 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` results.

## 6. Hermetic Test Plan

Preserve all 324 existing tests untouched (including all 68 tests in `tests/test_web_hygiene.py`) and append **6 new hermetic tests** to `tests/test_web_hygiene.py` (total **330 tests**; zero network, zero live Turso).

**Class `TestStudioVisualOverhaulHygiene`** (1 Node v24 behavioral test + 5 source tests):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_route_moods_have_distinct_palettes_including_amber_analytics` | Node v24 test on `globe-math.ts`: `home`, `jobs`, `analytics`, and `blueprint` have distinct `(primaryRgb, secondaryRgb)` tuples, and `analytics.secondaryRgb[0] > 0.8` (warm amber) | Current `analytics` secondary color is indigo (`0.51`), identical to `home` |
| `test_three_canvas_uses_postprocessing_bloom_chromatic_repulsion_and_pulse_bus` | `ThreeCanvas.tsx` imports `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass`, `OutputPass`, listens to `JHUNT_WEBGL_PULSE_EVENT`, uses `uPulse` and `uChromaStrength`, disposes `composer`, and passes GLSL `smoothstep`/`pow` safety checks | Current `ThreeCanvas.tsx` has no post-processing passes or pulse listener |
| `test_webgl_events_bus_is_ssr_safe_and_wired_into_ui` | `web/src/lib/webgl-events.ts` exists with `dispatchWebGLPulse` and `typeof window === "undefined"` guard; `SpotlightCard.tsx`, `BlueprintCatalog.tsx`, and `SkillGapMatcher.tsx` call `dispatchWebGLPulse` | `webgl-events.ts` does not exist yet |
| `test_spotlight_card_has_6_5_deg_tilt_iridescent_border_and_high_contrast_glow` | `SpotlightCard.tsx` uses `6.5` degree tilt, `translateY(-6px)`, `iridescent-border`, and spotlight circle `>= 280px` | Current `SpotlightCard.tsx` uses `2.5` degree tilt and `160px` circle |
| `test_editorial_hero_marquee_bento_grid_and_no_scrim_wall` | `page.tsx` removes `from-[#05070d]/85` and hero `border-b`, uses `clamp(`, `KineticMarquee`, `scroll-mt-24`; `BlueprintCatalog.tsx` uses `lg:col-span-2` Bento featured card | Current `page.tsx` has `from-[#05070d]/85` + `border-b` and no `KineticMarquee` |
| `test_magnetic_cursor_route_transition_and_nav_overlap_guard` | `MagneticCursor.tsx` checks `pointer: fine`, `prefers-reduced-motion`, `print:hidden`; `RouteTransition.tsx` uses `usePathname`; `layout.tsx` mounts `MagneticCursor` and `RouteTransition`; `Navbar.tsx` includes top clearance veil; `globals.css` defines `marquee-scroll`, `hero-line-reveal`, and `iridescent-spin` | `MagneticCursor.tsx` and `RouteTransition.tsx` do not exist yet |

**Proof of failure**: Add the 6 new tests to `tests/test_web_hygiene.py` first (before creating/editing `web/` files), run `uv run python -m unittest tests.test_web_hygiene -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **330 tests** (324 baseline + 6 new), all pass (`OK`), with zero Node v24 tests skipped.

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
uv run python -c "from pathlib import Path; f='web/src/lib/webgl-events.ts web/src/lib/globe-math.ts web/src/components/ThreeCanvas.tsx web/src/components/MagneticCursor.tsx web/src/components/KineticMarquee.tsx web/src/components/RouteTransition.tsx web/src/components/SpotlightCard.tsx web/src/components/Navbar.tsx web/src/components/BlueprintCatalog.tsx web/src/components/SkillGapMatcher.tsx web/src/app/layout.tsx web/src/app/page.tsx web/src/app/globals.css tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.15-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.15 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- `web/package.json` and `web/package-lock.json` are untouched.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.15)

- Installing `lenis`, `gsap`, `postprocessing`, or any new npm dependency.
- Loading external textures or modifying Python pipeline code (`src/`, `main.py`, `.github/workflows/`).

## Needs the User (after Build & Review)

1. Review live visual verification (desktop + mobile + bloom/chroma/repulsion/tilt/cursor/marquee/bento + nav overlap fix + reduced-motion) and explicitly approve `git commit` / `git push` once Stage 03 Review returns `APPROVED`.
