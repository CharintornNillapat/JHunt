# Task 7.14 Spec: Full-Page WebGL Experience (monopo London x Dogstudio x Unicorn Studio) & Translucent Glass UI

## 1. Metadata & References

- **Task ID**: 7.14
- **Date**: 2026-12-03
- **Baseline**: Commit `5094c2a` (`main...origin/main`, clean working tree, following Task 7.13). Baseline hermetic test suite: 318 tests passing (`uv run python -m unittest discover tests`, including 62 tests in `tests/test_web_hygiene.py`).
- **Target paths for Task 7.14 (complete allowed list for Stage 02/03 scope check)**:
  - **New**:
    - `web/src/components/GlobalWebGLStage.tsx`
    - `web/src/components/ScrollReveal.tsx`
  - **Edit**:
    - `web/src/lib/globe-math.ts`
    - `web/src/components/ThreeCanvas.tsx`
    - `web/src/app/layout.tsx`
    - `web/src/app/globals.css`
    - `web/src/components/SpotlightCard.tsx`
    - `web/src/components/Navbar.tsx`
    - `web/src/app/page.tsx`
    - `web/src/app/jobs/page.tsx`
    - `web/src/app/analytics/page.tsx`
    - `web/src/app/blueprints/[id]/page.tsx`
    - `web/src/components/BlueprintReader.tsx`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.14 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-human`, `antislop-layoutmobile`, `antislop-ui`, `emil-design-eng`, `impeccable`, `animation-performance`.

## 2. Goal

Elevate JHunt into a persistent full-page WebGL experience mounted once in `layout.tsx` (combining monopo London flowing silk shader, Dogstudio scroll-choreographed 3D dotted globe with route-aware moods, and Unicorn Studio volumetric light rays + translucent glassmorphism UI) while preserving readability, zero new dependencies, GLSL safety, and all 318 existing hermetic tests.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.14 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Web-only change using existing `three ^0.186.1` (`@types/three ^0.186.0`) and Tailwind CSS v4. Zero new npm or Python dependencies. Zero external image/texture/CDN loads. Do NOT modify `web/package.json`, `web/package-lock.json`, `src/`, `main.py`, `.github/workflows/`, or `AGENTS.md`.
- **GLSL ES 1.00 / 3.00 Safety (Critical)**:
  - Every `smoothstep(edge0, edge1, x)` call MUST strictly satisfy `edge0 < edge1`.
  - Every `pow(base, exp)` call MUST clamp the base with `max(base, 0.0001)` to avoid NaN/black-screen artifacts on strict GPUs.
  - Keep `1.0 - smoothstep(0.30, 0.50, dist)` and `0.0001), 3.0)` intact inside the dot and Fresnel shaders (preserving Task 7.13 shader contract tests).
  - Wrap `new THREE.WebGLRenderer(...)` inside `try/catch` so WebGL-less environments degrade silently with zero console errors.
  - Pause `requestAnimationFrame` on `prefers-reduced-motion: reduce` (1 static frame), `IntersectionObserver` off-screen, and `document.visibilitychange` (`document.hidden`).
  - Dispose all geometries, materials, listeners, observers, and `WebGLRenderer` (`dispose()` + `forceContextLoss()`) on unmount.
- **Next.js 16 & Hydration Safety**:
  - Read `web/AGENTS.md` before editing `web/`.
  - Because `web/src/app/layout.tsx` is a Server Component, do NOT pass `ssr: false` directly to `next/dynamic` inside `layout.tsx`. Instead, mount `ThreeCanvas` through client wrapper `web/src/components/GlobalWebGLStage.tsx` (`"use client"` with `dynamic(() => import("@/components/ThreeCanvas"), { ssr: false })`).
  - Keep `ScrollReveal` and `SpotlightCard` SSR-safe with zero hydration mismatch (`#418`).
  - Preserve `export const revalidate = 3600;` on `/`, `/jobs`, `/analytics` and `revalidate = 60;` on `/blueprints/[id]`.
- **Readability, Contrast & Accessibility (`antislop-human`, `antislop-layoutmobile`)**:
  - Long-form reading on `/blueprints/[id]` uses a high-contrast dark frosted surface (`bg-[#090b10]/80 backdrop-blur-xl`) and dimmed/slowed WebGL mood (`globeOpacity: 0.38`, `motionScale: 0.45`).
  - `SpotlightCard` 3D micro-tilt (`±2.5deg`) is pointer-mouse only (disabled on touch devices and `prefers-reduced-motion: reduce`).
  - Keep `print:hidden` on the WebGL stage and `canvas { display: none !important; }` in `@media print`.
  - Zero horizontal overflow (`overflow-x-hidden` safe on mobile and desktop).
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **WebGL canvas is trapped inside `/` Hero only (`web/src/app/page.tsx:18-40`, `web/src/app/layout.tsx:74-82`)**:
   - `ThreeCanvas` is mounted only inside `<section>` on `/` (`page.tsx:36`) with `position: absolute`, so scrolling down `/` or navigating to `/jobs`, `/analytics`, or `/blueprints/[id]` drops back to a flat static `#08080a` background.
2. **Opaque surfaces block background depth across pages**:
   - `web/src/components/SpotlightCard.tsx:38` uses solid `bg-[#0d0e12]` without translucency or micro-tilt.
   - `web/src/app/page.tsx:35`, `web/src/app/jobs/page.tsx:37`, `web/src/app/analytics/page.tsx:50`, and `web/src/components/BlueprintReader.tsx:598` paint solid `#08080a` gradients over the viewport.
3. **No scroll choreography, no monopo silk shader, no Unicorn volumetric rays, and no route-aware moods**:
   - `web/src/lib/globe-math.ts` currently only computes static lat/lon coordinates, Fibonacci points, and arc control points; it has no scroll camera rig or per-route mood palette.
   - `web/src/components/Navbar.tsx:32` is a flat full-width bar rather than a floating glass pill header.

## 5. Proposed Changes

### 5.1 `web/src/lib/globe-math.ts`

Preserve all existing exports (`Vec3`, `TechHub`, `BANGKOK_HUB`, `TECH_HUBS`, `FibonacciSphereData`, `latLonToVector3`, `computeInitialGlobeRotation`, `generateFibonacciSpherePoints`, `computeArcControlPoint`) untouched, and add pure zero-import exports:

```ts
export type RouteMoodKey = "home" | "jobs" | "analytics" | "blueprint";

export interface RouteMood {
  key: RouteMoodKey;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  globeOpacity: number;
  auroraIntensity: number;
  rayIntensity: number;
  motionScale: number;
}

export interface ScrollCameraRig {
  cameraZ: number;
  cameraY: number;
  globeX: number;
  globeY: number;
  globeZ: number;
  extraRotY: number;
  extraRotX: number;
  globeScale: number;
  rayAngle: number;
}

export function getRouteMood(pathname: string | null | undefined): RouteMood
export function computeScrollCameraRig(
  scrollProgress: number,
  isMobile: boolean,
  moodKey: RouteMoodKey
): ScrollCameraRig
```

- **`getRouteMood(pathname)`**:
  - `pathname` starting with `"/blueprints"` -> `"blueprint"` (calm reading mood: `globeOpacity: 0.38`, `auroraIntensity: 0.55`, `rayIntensity: 0.35`, `motionScale: 0.45`, cool deep cyan/slate-indigo).
  - `pathname` starting with `"/jobs"` -> `"jobs"` (emerald-cyan energy: `globeOpacity: 0.78`, `auroraIntensity: 0.85`, `rayIntensity: 0.65`, `motionScale: 0.80`).
  - `pathname` starting with `"/analytics"` -> `"analytics"` (sky-indigo precision: `globeOpacity: 0.82`, `auroraIntensity: 0.90`, `rayIntensity: 0.72`, `motionScale: 0.85`).
  - Default (`"/"` or empty) -> `"home"` (signature cyan-indigo hero: `globeOpacity: 1.0`, `auroraIntensity: 1.0`, `rayIntensity: 0.90`, `motionScale: 1.0`).
- **`computeScrollCameraRig(scrollProgress, isMobile, moodKey)`**:
  - Clamps `p` to `[0, 1]` (safe against `NaN`/`Infinity`).
  - Desktop (`!isMobile`): smoothly interpolates `globeX` from right-offset (`11.5` on home, `12.5` on blueprint) toward gentler horizontal sway across scroll, `cameraZ` from `37` to `44`, `cameraY` subtle drift, `extraRotY = p * Math.PI * 0.95`, `extraRotX = (p - 0.5) * 0.24`, `globeScale` (`1.06` at top -> `0.94` deeper down; `0.90` on blueprint), and `rayAngle` sweeping with scroll.
  - Mobile (`isMobile`): keeps `globeX = 0`, pulls `cameraZ` to `47 + p * 4`, sets `globeScale = 0.78` so text readability stays clean on narrow viewports.

### 5.2 New `web/src/components/GlobalWebGLStage.tsx`

- `"use client"` wrapper importing `ThreeCanvas` via `next/dynamic(() => import("@/components/ThreeCanvas"), { ssr: false })` so `layout.tsx` remains a Server Component while keeping Three.js strictly client-side and non-blocking for SSR.

### 5.3 `web/src/components/ThreeCanvas.tsx`

Upgrade `ThreeCanvas` into a persistent full-viewport (`fixed inset-0 z-0 pointer-events-none select-none print:hidden`) WebGL stage:

1. **Route-Aware Mood Without Renderer Remount**:
   - Read `pathname = usePathname()` from `next/navigation` and update a `moodRef` inside a lightweight `useEffect([pathname])` so navigating between `/`, `/jobs`, `/analytics`, and `/blueprints/[id]` smoothly lerps shader colors, opacity, rays, and camera rig without recreating the WebGL context.
2. **Layer 0: Full-Screen `monopo London` Silk Aurora + `Unicorn Studio` Volumetric Rays Quad**:
   - Clip-space full-screen `PlaneGeometry(2, 2)` (`frustumCulled = false`, `renderOrder = -10`) with `ShaderMaterial` (`depthTest: false`, `depthWrite: false`, `transparent: false` or alpha over `#05070d`).
   - Uniforms: `uTime`, `uResolution`, `uMouse` (`vec2`), `uMouseVel` (`float`), `uScroll` (`float`), `uColorA` (`vec3`), `uColorB` (`vec3`), `uAuroraIntensity` (`float`), `uRayIntensity` (`float`), `uRayAngle` (`float`), `uOpacityScale` (`float`).
   - Domain-warped flowing dark-silk nebula (`#05070d` base) perturbed smoothly by `uMouse` and `uMouseVel`, overlaid with diagonal volumetric god-rays rotating subtly with cursor & `uRayAngle`, plus subtle 1/255 screen-space film-grain dither to eliminate dark gradient banding.
   - Strictly enforce `edge0 < edge1` on every `smoothstep` and `pow(max(..., 0.0001), ...)` on every `pow`.
3. **Layers 1-4: `Dogstudio` Scroll-Choreographed 3D Centerpiece**:
   - Preserve the Task 7.13 COBE 3D Dotted Globe (`2200` desktop / `900` mobile dots), Igloo Fresnel Crystalline Atmosphere Shell, Geodesic `IcosahedronGeometry` Wireframe, 2 Architectural Orbit Rings, Bangkok Hub Beacon + Radar Pulse, 5 `QuadraticBezierCurve3` Global Tech Arcs + Data Packets, `FogExp2`, and Ambient Dust Motes.
   - Track scroll progress via passive `window.addEventListener("scroll", ...)` (`scrollY / Math.max(1, docHeight - innerHeight)`), track mouse position and damped velocity (`uMouseVel`), and smoothly lerp (`0.045`) `camera.position`, `globeGroup.position`, `globeGroup.scale`, `spinGroup.rotation`, and route mood colors/intensities each frame.
4. **Lifecycle & Safety**:
   - Keep `try { renderer = new THREE.WebGLRenderer(...); } catch { return; }`, `prefers-reduced-motion: reduce` (render 1 composed frame, no loop), `IntersectionObserver` + `document.visibilitychange` dual pause, `ResizeObserver` on container, and full scene traversal disposal + `renderer.dispose()` + `renderer.forceContextLoss()` on unmount.

### 5.4 `web/src/app/layout.tsx` & `web/src/app/globals.css`

- **`web/src/app/layout.tsx`**:
  - Remove the static `-z-10` top light beam div (`lines 76-79`).
  - Mount `<GlobalWebGLStage />` inside `<body>` (`bg-[#05070d]`).
  - Wrap `<Navbar />` and `<div className="relative z-10 flex-1 flex flex-col">{children}</div>` above the `z-0` WebGL stage.
- **`web/src/app/globals.css`**:
  - Add reusable `.glass-surface` utility (`background: rgba(10, 12, 18, 0.62); backdrop-filter: blur(20px); border: 1px solid rgba(255, 255, 255, 0.10);`).
  - In `@media print`, add `canvas { display: none !important; }` to guarantee clean A4 prints.

### 5.5 `web/src/components/SpotlightCard.tsx` & New `web/src/components/ScrollReveal.tsx`

- **`web/src/components/SpotlightCard.tsx`**:
  - Upgrade base surface from `bg-[#0d0e12] border-white/[0.07]` to translucent glassmorphism `bg-[#0a0c12]/62 backdrop-blur-xl border-white/[0.10] shadow-lg shadow-black/25`.
  - Add subtle top specular edge highlight (`bg-gradient-to-r from-transparent via-white/[0.16] to-transparent`).
  - Add subtle pointer-only 3D micro-tilt (`±2.5deg` `rotateX`/`rotateY` via `onPointerMove` checking `e.pointerType === "mouse"` and `!prefersReducedMotion`), smoothly resetting to `0deg` on `onPointerLeave`.
- **New `web/src/components/ScrollReveal.tsx`**:
  - `"use client"` component (`{ children, className, delayMs = 0 }`) using `IntersectionObserver` (`threshold: 0.08`, unobserves after revealing) to animate `opacity` and `translateY(14px -> 0)` (compositor-only, `motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:transition-none`).
  - SSR-safe: does not read `window` during initial render (prevents hydration mismatch `#418`).

### 5.6 `web/src/components/Navbar.tsx`

- Upgrade to a **Floating Glass Pill Header** (`sticky top-3 z-50 w-full px-3 sm:px-6 print:hidden`) wrapping a centered glass pill (`max-w-6xl mx-auto h-14 px-3 sm:px-5 rounded-2xl bg-[#0a0c12]/65 backdrop-blur-xl border transition-all duration-200`) that subtly tightens and gains a faint cyan rim glow (`border-cyan-500/25 bg-[#080a10]/80 shadow-cyan-950/30`) when `window.scrollY > 24`.
- Keep clean `JHunt` brand (zero `Obsidian Hub // V2`), all 3 nav links (`Blueprints` `/`, `Jobs` `/jobs`, `Market Analytics` `/analytics`), and `GitHub` link intact.

### 5.7 `web/src/app/page.tsx`, `jobs/page.tsx`, `analytics/page.tsx`, `blueprints/[id]/page.tsx`, `BlueprintReader.tsx`

- **`web/src/app/page.tsx`**:
  - Remove duplicate `ThreeCanvas` dynamic import and `<ThreeCanvas />` element (now mounted globally in `layout.tsx`).
  - Remove opaque `bg-gradient-to-b from-[#08080a] via-[#0d0e12]/50 to-[#08080a]` from hero `<section>` while keeping `relative isolate overflow-hidden border-b border-white/[0.06]` and the left-side desktop readability scrim (`z-[5]`, soft translucent `from-[#05070d]/85 via-[#05070d]/45 to-transparent`).
  - Elevate hero to **Full-Viewport Editorial Hero** (`min-h-[72vh] lg:min-h-[78vh] flex items-center py-14 sm:py-20`) with large headline, plain-English subtitle, 3 glass CTA buttons (`Explore Blueprints` -> `#catalog`, `Browse Live Jobs` -> `/jobs`, `Check Your Stack` -> `/analytics`), and a subtle bottom scroll cue.
  - Add `id="catalog"` to `<main>` and wrap `<BlueprintCatalog initialProjects={projects} />` in `<ScrollReveal>`.
- **`web/src/app/jobs/page.tsx` & `web/src/app/analytics/page.tsx`**:
  - Remove opaque `bg-gradient-to-b from-[#08080a] via-[#0d0e12]/50 to-[#08080a]` from header `<section>` (use translucent `bg-transparent` / `border-b border-white/[0.06]`) so the global WebGL stage flows visibly behind headers and glass KPI cards.
  - Wrap main sections with `<ScrollReveal>`.
- **`web/src/components/BlueprintReader.tsx` & `web/src/app/blueprints/[id]/page.tsx`**:
  - Remove opaque `bg-[#08080a]` on outer wrapper, `<main>`, and `<footer>`, and remove opaque `bg-gradient-to-b from-[#0d0e12]/60 to-[#08080a]` on Hero section; use dark frosted glass card (`bg-[#090b10]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-6 sm:p-10`) around `<article>` and translucent glass on the summary bar and sticky TOC so long technical specs remain effortless to read.
  - Adjust sticky action sub-header offset (`top-20` or `top-[74px]`) so it sits cleanly beneath the floating glass pill Navbar.
  - Preserve every Task 7.12 fix (`pre(` override, `stripBlueprintLeadMetadata`, `Copy Markdown` / `Copy`, `/jobs?skills=`, `/analytics`, section explainers).

### 5.8 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.14 entry under Phase 7 and tick `[x]` after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.14 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` results.

## 6. Hermetic Test Plan

Preserve all 318 existing tests untouched (including all 62 existing tests in `tests/test_web_hygiene.py`) and append **6 new hermetic tests** to `tests/test_web_hygiene.py` (total **324 tests**; zero network, zero live Turso).

**Class `TestGlobeMathScrollAndMoodBehavior`** (2 Node v24 behavioral tests executing `web/src/lib/globe-math.ts` directly):

| Test | Input | Expected |
|---|---|---|
| `test_get_route_mood_maps_all_routes_and_dims_blueprint_reader` | `["/", "/jobs", "/analytics", "/blueprints/56", null]` | Maps to keys `["home", "jobs", "analytics", "blueprint", "home"]`; `blueprint.globeOpacity < home.globeOpacity` and `blueprint.motionScale < home.motionScale` |
| `test_compute_scroll_camera_rig_clamps_progress_and_adapts_for_mobile` | `scrollProgress` values `-0.5`, `0`, `1`, `2.5` on desktop vs mobile (`home`) | `-0.5` clamps equal to `0`, `2.5` clamps equal to `1`; `extraRotY` increases from `0` to `1`; desktop has positive `globeX` at top (`0`), mobile has `globeX === 0` and larger `cameraZ` |

**Class `TestFullPageWebGLAndGlassUiHygiene`** (4 source tests):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_layout_mounts_global_webgl_stage_and_home_has_no_duplicate_canvas` | `layout.tsx` imports and renders `GlobalWebGLStage`; `GlobalWebGLStage.tsx` exists with `"use client"` and `ssr: false`; `page.tsx` does not import or render `ThreeCanvas` | `ThreeCanvas` is currently in `page.tsx`, and `GlobalWebGLStage.tsx` does not exist |
| `test_three_canvas_is_fixed_full_page_with_monopo_unicorn_uniforms_and_glsl_safety` | `ThreeCanvas.tsx` uses `fixed inset-0`, `print:hidden`, `usePathname`, `getRouteMood`, `computeScrollCameraRig`, uniforms `uMouse`, `uMouseVel`, `uScroll`, `uColorA`, `uRayIntensity`; every `smoothstep(a, b, ...)` has `a < b`; every `pow(` clamps base via `max(..., 0.0001)` | `ThreeCanvas.tsx` currently uses `absolute inset-0` with no background quad shader or scroll rig |
| `test_spotlight_card_and_scroll_reveal_implement_glassmorphism_and_reduced_motion` | `SpotlightCard.tsx` uses `backdrop-blur-xl` (not opaque `bg-[#0d0e12]`) and pointer micro-tilt; `ScrollReveal.tsx` exists with `IntersectionObserver` and `motion-reduce:` classes | `SpotlightCard.tsx` currently uses opaque `bg-[#0d0e12]` and `ScrollReveal.tsx` does not exist |
| `test_pages_and_globals_css_allow_full_page_webgl_and_hide_canvas_on_print` | `page.tsx` has editorial hero CTAs (`/jobs`, `/analytics`, `#catalog`) and `<ScrollReveal`; `jobs/page.tsx` and `analytics/page.tsx` do not have opaque `from-[#08080a] via-[#0d0e12]/50 to-[#08080a]`; `BlueprintReader.tsx` uses translucent dark glass `backdrop-blur-xl` around article; `globals.css` hides `canvas` in `@media print` | Pages currently have opaque `#08080a` hero gradients and `globals.css` has no print `canvas` hide rule |

**Proof of failure**: Add the 6 new tests to `tests/test_web_hygiene.py` first (before editing/creating `web/` files), run `uv run python -m unittest tests.test_web_hygiene -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **324 tests** (318 baseline + 6 new), all pass (`OK`), with zero Node v24 tests skipped.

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
uv run python -c "from pathlib import Path; f='web/src/components/GlobalWebGLStage.tsx web/src/components/ScrollReveal.tsx web/src/lib/globe-math.ts web/src/components/ThreeCanvas.tsx web/src/app/layout.tsx web/src/app/globals.css web/src/components/SpotlightCard.tsx web/src/components/Navbar.tsx web/src/app/page.tsx web/src/app/jobs/page.tsx web/src/app/analytics/page.tsx web/src/app/blueprints/[id]/page.tsx web/src/components/BlueprintReader.tsx tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.14-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.14 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- `web/package.json` and `web/package-lock.json` are untouched.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.14)

- Installing `lenis`, `gsap`, `cobe`, `@react-three/fiber`, or any new npm package.
- Loading external textures, HDRIs, or WebGL assets from CDNs.
- Modifying Python pipeline code (`src/`, `main.py`) or `.github/workflows/`.

## Needs the User (after Build & Review)

1. Review live visual verification across `/`, `/jobs`, `/analytics`, and `/blueprints/[id]` (desktop + mobile + scroll choreography + glass readability + reduced-motion) and explicitly approve `git commit` / `git push` once Stage 03 Review returns `APPROVED`.
