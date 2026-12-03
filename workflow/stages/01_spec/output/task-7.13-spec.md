# Task 7.13 Spec: Igloo.inc + COBE 3D Dotted Globe Hero Upgrade (`ThreeCanvas.tsx`)

## 1. Metadata & References

- **Task ID**: 7.13
- **Date**: 2026-12-03
- **Baseline**: Commit `f8713a7` (`main...origin/main`, clean working tree, following Task 7.12). Baseline hermetic test suite: 312 tests passing (`uv run python -m unittest discover tests`).
- **Target paths for Task 7.13 (complete allowed list for Stage 02/03 scope check)**:
  - **New**:
    - `web/src/lib/globe-math.ts`
  - **Edit**:
    - `web/src/components/ThreeCanvas.tsx`
    - `web/src/app/page.tsx`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Git-ignore check**: Verified via `git check-ignore -v` (exit code `1`) that none of the Task 7.13 target paths are git-ignored.
- **Applicable Skills**: `antislop`, `antislop-code`, `antislop-human`, `antislop-layoutmobile`, `antislop-ui`, `emil-design-eng`, `impeccable`, `animation-performance`.

## 2. Goal

Upgrade the `/` hero 3D background (`ThreeCanvas.tsx`) from a generic 160-dot node cloud into an Igloo.inc-inspired crystalline atmosphere + COBE-style 3D dotted globe centered on Bangkok/Thailand with orbital tech-hub arcs, zero external textures, zero new dependencies, high hero text contrast, and resilient WebGL lifecycle management.

## 3. Engineering & antislop Protocol Compliance

- **Zero em dashes (`U+2014`)**: Every file created or edited in Task 7.13 must contain zero `U+2014` characters. Use colons (`:`), hyphens (`-`), periods (`.`), or parentheses instead.
- **Cost & Dependencies**: 100% Free Tier. Web-only change using existing `three ^0.186.1` (`@types/three ^0.186.0`) in `web/package.json`. Zero new npm or Python dependencies. Zero external image/texture/CDN network loads (100% procedural math + custom GLSL shaders). Do NOT modify `web/package.json`, `web/package-lock.json`, `src/`, `main.py`, `.github/workflows/`, or `AGENTS.md`.
- **Palette & Visual Restraint (`impeccable`, `emil-design-eng`, `antislop-ui`)**:
  - Obsidian canvas `#08080a` with cool ice-white (`#e0f2fe`), cyan (`#22d3ee`), sky (`#38bdf8`), and indigo (`#818cf8`) accents matching the JHunt design system.
  - Hero readability first: keep the globe positioned to the right on desktop with a subtle left-side gradient scrim so hero typography stays high-contrast; center and softly dim on mobile with zero horizontal overflow (`hScroll: false`).
  - Heavy damped mouse lerp (`0.04` to `0.06`) for calm, physical motion; never frantic or jittery.
- **Performance & Accessibility (`animation-performance`, `antislop-human`)**:
  - Cap `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` and use `powerPreference: "low-power"`.
  - Respect `prefers-reduced-motion: reduce`: render one clean static composed frame (Bangkok facing viewer) and do NOT start a `requestAnimationFrame` loop.
  - Pause `requestAnimationFrame` when hero is off-screen (`IntersectionObserver`) AND when browser tab is hidden (`document.visibilitychange`).
  - Guard `new THREE.WebGLRenderer(...)` inside `try/catch` so WebGL-less browsers degrade silently with zero console errors.
  - Dispose every `BufferGeometry`, `Material` (single or array), `ResizeObserver`, `IntersectionObserver`, event listener, and `WebGLRenderer` (`dispose()` + `forceContextLoss()`) on unmount.
- **Web Module Rules**:
  - Read `web/AGENTS.md` before editing `web/`.
  - Keep `web/src/lib/globe-math.ts` strictly pure, zero-import, erasable TypeScript so `tests/test_web_hygiene.py` executes it directly in Node v24.
  - Keep `export const revalidate = 3600;` and `dynamic(() => import("@/components/ThreeCanvas"), ...)` in `web/src/app/page.tsx`.
- **Safety**: Never run production pipeline commands, Turso SQL writes, `gh workflow`, or `git commit` / `git push`.

## 4. Current Behavior (Evidence)

1. **Generic random dot cloud (`web/src/components/ThreeCanvas.tsx:34-93`)**:
   - Currently spawns `60` (mobile) / `160` (desktop) random cubes of `PointsMaterial` dots with brute-force `O(N^2)` proximity `LineSegments`, looking like a generic boilerplate particle background with no Thailand/Bangkok identity or crystalline depth.
2. **Missing `visibilitychange` pause and WebGL `try/catch` (`web/src/components/ThreeCanvas.tsx:24-32,140-224`)**:
   - `new THREE.WebGLRenderer(...)` at line 24 is unguarded and throws an uncaught runtime error if WebGL context creation fails.
   - Animation loop pauses via `IntersectionObserver` (line 210) but continues running when the browser tab is backgrounded (`visibilitychange` is not handled).
3. **Negative z-index stacking risk (`web/src/app/page.tsx:21,35` and `web/src/components/ThreeCanvas.tsx:251`)**:
   - Hero `<section>` (`page.tsx:35`) lacks `isolate`, while `ThreeCanvas` and its loading placeholder use `-z-10`, risking background clipping behind parent backgrounds and lacking a left-side contrast scrim for hero copy.

## 5. Proposed Changes

### 5.1 New `web/src/lib/globe-math.ts`

Pure, zero-import, erasable TypeScript module exporting:

```ts
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TechHub {
  id: string;
  name: string;
  lat: number;
  lon: number;
  isPrimary?: boolean;
}

export const BANGKOK_HUB: TechHub = {
  id: "bangkok",
  name: "Bangkok",
  lat: 13.7563,
  lon: 100.5018,
  isPrimary: true,
};

export const TECH_HUBS: readonly TechHub[] = [
  BANGKOK_HUB,
  { id: "singapore", name: "Singapore", lat: 1.3521, lon: 103.8198 },
  { id: "tokyo", name: "Tokyo", lat: 35.6762, lon: 139.6503 },
  { id: "bengaluru", name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { id: "london", name: "London", lat: 51.5072, lon: -0.1276 },
  { id: "san-francisco", name: "San Francisco", lat: 37.7749, lon: -122.4194 },
];

export interface FibonacciSphereData {
  positions: Float32Array;
  weights: Float32Array;
}

export function latLonToVector3(latDeg: number, lonDeg: number, radius: number): Vec3
export function computeInitialGlobeRotation(latDeg: number, lonDeg: number): { rotX: number; rotY: number }
export function generateFibonacciSpherePoints(count: number, radius: number): FibonacciSphereData
export function computeArcControlPoint(start: Vec3, end: Vec3, altitudeFactor?: number): Vec3
```

- **`latLonToVector3(latDeg, lonDeg, radius)`**:
  - `phi = ((90 - latDeg) * Math.PI) / 180`
  - `theta = ((lonDeg + 180) * Math.PI) / 180`
  - `x = -radius * Math.sin(phi) * Math.cos(theta)`
  - `y = radius * Math.cos(phi)`
  - `z = radius * Math.sin(phi) * Math.sin(theta)`
- **`computeInitialGlobeRotation(latDeg, lonDeg)`**:
  - Computes `{ rotX, rotY }` so the unit vector of `(latDeg, lonDeg)` faces `+Z` toward the camera on initial render (for Bangkok `13.7563, 100.5018`).
- **`generateFibonacciSpherePoints(count, radius)`**:
  - Deterministic golden-angle Fibonacci lattice (`goldenAngle = Math.PI * (3 - Math.sqrt(5))`) producing `positions` (`Float32Array(count * 3)`) and `weights` (`Float32Array(count)`).
  - Deterministic procedural weight modulation in `[0.18, 1.0]` using smooth trigonometric harmonics of normalized `(nx, ny, nz)` (zero `Math.random()`, zero external textures) to create sculptural COBE-style brightness variation across the sphere.
- **`computeArcControlPoint(start, end, altitudeFactor = 0.35)`**:
  - Computes midpoint of `start` and `end`, handles antipodal fallback cleanly, normalizes onto `baseRadius = (|start| + |end|) / 2`, and lifts radially by `baseRadius * (1 + Math.max(0.12, altitudeFactor * (chord / (2 * baseRadius))))` so the Bezier control point is always strictly outside the sphere surface and scales proportionally with hub distance.

### 5.2 `web/src/components/ThreeCanvas.tsx`

Rebuild `ThreeCanvas` using `three` and `@/lib/globe-math`:

1. **WebGL Context Guard**:
   - Wrap `new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" })` in `try { ... } catch { return; }`.
2. **Scene, Fog, Camera & Responsive Placement**:
   - `scene.fog = new THREE.FogExp2(0x08080a, 0.011);`
   - `camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200); camera.position.set(0, 0, 42);`
   - `globeGroup = new THREE.Group()`:
     - Desktop (`width >= 768`): `globeGroup.position.set(11, -0.5, 0)`, `uOpacityScale = 1.0`.
     - Mobile (`width < 768`): `globeGroup.position.set(0, 0.5, -4)`, `uOpacityScale = 0.55`.
     - Update responsive offset and opacity uniform inside `ResizeObserver` when viewport crosses `768px`.
   - Set initial rotation via `computeInitialGlobeRotation(BANGKOK_HUB.lat, BANGKOK_HUB.lon)` so Bangkok faces the viewer immediately.
3. **COBE-Style 3D Dotted Globe (`THREE.Points` + Custom GLSL `ShaderMaterial`)**:
   - `DOT_COUNT = isMobile ? 900 : 2200`, `GLOBE_RADIUS = 13.5`.
   - `BufferGeometry` populated from `generateFibonacciSpherePoints(DOT_COUNT, GLOBE_RADIUS)` with `position` and `aWeight` attributes.
   - Custom GLSL vertex + fragment shader:
     - Crisp circular dot anti-aliasing via `smoothstep(0.5, 0.30, length(gl_PointCoord - vec2(0.5)))`.
     - Front-bright / back-dim spherical shading using view-space normal dot product (`frontFacing = clamp(dot(vViewNormal, vec3(0.0, 0.0, 1.0)) * 0.5 + 0.5, 0.0, 1.0)`).
     - Palette blend from slate-indigo (`#818cf8`) on dark rim through cyan (`#22d3ee`) to ice-white (`#e0f2fe`) on front-facing high-weight dots.
4. **Igloo.inc Crystalline Frost Atmosphere, Geodesic Shell & Orbit Rings**:
   - **Fresnel Crystalline Atmosphere Shell**: `SphereGeometry(GLOBE_RADIUS * 1.12, 48, 48)` with custom GLSL `ShaderMaterial` (`pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 3.0)`), cool ice-cyan/sky color, `THREE.AdditiveBlending`, `depthWrite: false`, `transparent: true`.
   - **Faceted Crystalline Geodesic Shell**: `WireframeGeometry(new THREE.IcosahedronGeometry(GLOBE_RADIUS * 1.03, 2))` rendered as `LineSegments` (`opacity: 0.06`, `#38bdf8`, `AdditiveBlending`, `depthWrite: false`).
   - **Architectural Orbit Rings**: 2 thin `TorusGeometry(GLOBE_RADIUS * 1.24, 0.035, 8, 96)` / `TorusGeometry(GLOBE_RADIUS * 1.36, 0.025, 8, 96)` hairline rings tilted at complementary angles (`opacity: 0.12`, `#38bdf8` and `#818cf8`), counter-rotating gently.
5. **Bangkok Hub Beacon, Radar Pulse & 5 Orbital Data Arcs**:
   - Compute Bangkok 3D position via `latLonToVector3(BANGKOK_HUB.lat, BANGKOK_HUB.lon, GLOBE_RADIUS * 1.008)`.
   - Bright cyan-white beacon core (`SphereGeometry(0.28, 16, 16)`) + expanding radar pulse ring (`RingGeometry(0.32, 0.44, 32)`) aligned to Bangkok's outward surface normal (`lookAt` outward), pulsing smoothly in the animation loop.
   - For each of the 5 non-primary hubs in `TECH_HUBS` (Singapore, Tokyo, Bengaluru, London, San Francisco):
     - Build `THREE.QuadraticBezierCurve3(bkkVec, controlVec, hubVec)` using `computeArcControlPoint`.
     - Render arc curve (`BufferGeometry().setFromPoints(curve.getPoints(48))`, `LineBasicMaterial`, `#38bdf8`, `opacity: 0.28`, `AdditiveBlending`, `depthWrite: false`) + small destination hub dot.
     - Animate a glowing data-packet dot (`SphereGeometry(0.14, 10, 10)` or `Points`) advancing along each curve (`curve.getPoint((t * speed + phase) % 1)`).
6. **Ambient Ice/Data Dust Motes**:
   - `MOTE_COUNT = isMobile ? 50 : 120` drifting subtly in surrounding 3D space (`PointsMaterial` or shader with low opacity `0.35`, `#bae6fd`).
7. **Heavy Damped Lerp, Reduced Motion, Dual Pause & Complete Disposal**:
   - Mouse parallax via passive `mousemove` listener with heavy damped lerp (`0.045`) + gentle continuous base Y drift (`0.0012`).
   - If `reduceMotion` is true: render 1 static composed frame and skip `requestAnimationFrame`; still dispose everything on unmount.
   - Pause animation loop whenever `!isIntersecting || document.hidden` (wired to both `IntersectionObserver` and `document.addEventListener("visibilitychange", ...)`), and resume when both visible and intersecting.
   - On unmount: cancel `animationFrameId`, remove `mousemove` and `visibilitychange`, disconnect `ResizeObserver` and `IntersectionObserver`, traverse `scene` to dispose all geometries and materials, call `renderer.dispose()` and `renderer.forceContextLoss()`, and remove `renderer.domElement`.
   - Wrapper `div`: `className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"` (no `-z-10`).

### 5.3 `web/src/app/page.tsx`

- Update `ThreeCanvas` dynamic loading placeholder to use `z-0` (instead of `-z-10`).
- Add `isolate` to the hero `<section>` (`className="relative isolate overflow-hidden border-b border-white/[0.07] bg-gradient-to-b from-[#08080a] via-[#0d0e12]/50 to-[#08080a] py-16 sm:py-20"`).
- Add a subtle left-side desktop contrast scrim between `ThreeCanvas` (`z-0`) and the Hero content (`relative z-10`):
  ```tsx
  <div
    className="pointer-events-none absolute inset-0 z-[5] hidden md:block bg-gradient-to-r from-[#08080a] via-[#08080a]/75 to-transparent"
    aria-hidden="true"
  />
  ```
- Keep all Hero copy, `revalidate = 3600`, and `<BlueprintCatalog initialProjects={projects} />` untouched from Task 7.12.

### 5.4 Bookkeeping

- `docs/contexts/task-ledger.md`: add Task 7.13 entry under Phase 7 and tick `[x]` after Verification Plan passes.
- `workflow/stages/02_build/output/build-report.md`: record Task 7.13 proof-of-failure output, changed files, test counts, and `npm run lint` / `npm run build` results.

## 6. Hermetic Test Plan

Append **6 new hermetic tests** to `tests/test_web_hygiene.py` (preserving all 312 existing tests untouched; zero network, zero live Turso).

**Class `TestGlobeMathBehavior`** (3 Node v24 behavioral tests executing `web/src/lib/globe-math.ts` directly):

| Test | Input | Expected |
|---|---|---|
| `test_lat_lon_to_vector3_places_bangkok_and_hubs_on_sphere_surface` | `BANGKOK_HUB` (`13.7563, 100.5018`), all `TECH_HUBS`, North Pole `(90, 0)`, South Pole `(-90, 0)` with `radius = 13.5` | Every point has `Math.hypot(x, y, z)` within `1e-6` of `13.5`; North Pole `y ≈ 13.5`, South Pole `y ≈ -13.5`; `BANGKOK_HUB.lat === 13.7563` and `lon === 100.5018` |
| `test_generate_fibonacci_sphere_points_is_deterministic_and_bounded` | `generateFibonacciSpherePoints(128, 13.5)` called twice | `positions.length === 384`, `weights.length === 128`, every point radius within `1e-5` of `13.5`, every weight in `[0.1, 1.0]`, and both calls produce identical arrays |
| `test_compute_arc_control_point_lifts_above_sphere_surface` | `Bangkok -> Singapore` vs `Bangkok -> San Francisco` (`radius = 13.5`) | Both control points have radial magnitude strictly `> 13.5`, and `|control(BKK->SF)| > |control(BKK->SG)|` |

**Class `TestThreeCanvasIglooCobeHygiene`** (3 source tests):

| Test | Asserts | Fails on current code because |
|---|---|---|
| `test_three_canvas_uses_glsl_shaders_bangkok_hub_and_no_external_textures` | `ThreeCanvas.tsx` imports `globe-math`, uses `ShaderMaterial`, `QuadraticBezierCurve3`, `FogExp2`, `IcosahedronGeometry`, references `BANGKOK_HUB` and `TECH_HUBS`, and contains no `TextureLoader`, `http://`, or `https://` | Current `ThreeCanvas.tsx` uses `PointsMaterial` + random cube with no shaders, arcs, or `globe-math` |
| `test_three_canvas_handles_webgl_fallback_reduced_motion_visibility_and_disposal` | `ThreeCanvas.tsx` wraps `WebGLRenderer` in `try`, checks `prefers-reduced-motion: reduce`, registers `IntersectionObserver` and `visibilitychange`, and disposes geometries/materials/renderer on cleanup | Current `ThreeCanvas.tsx` has no `try` around `WebGLRenderer` and no `visibilitychange` pause |
| `test_home_page_isolates_hero_stacking_context_with_scrim` | `web/src/app/page.tsx` has `isolate` on hero `<section>` and no `-z-10` on `ThreeCanvas` placeholder, and `ThreeCanvas.tsx` uses `z-0` (not `-z-10`) | Both `page.tsx:21` and `ThreeCanvas.tsx:251` currently use `-z-10` and hero `<section>` lacks `isolate` |

**Proof of failure**: Add the 6 new tests to `tests/test_web_hygiene.py` first (before creating `globe-math.ts` or editing `ThreeCanvas.tsx`/`page.tsx`), run `uv run python -m unittest tests.test_web_hygiene -v`, and record the failing output in `workflow/stages/02_build/output/build-report.md`.

## 7. Verification Plan (PowerShell)

1. **Python & Node v24 hermetic test suite** (with credentials blanked):
```powershell
cd "C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt"
foreach($v in 'TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TURSO_API_TOKEN','GEMINI_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID','NEXT_PUBLIC_APP_URL','VERCEL_PROJECT_PRODUCTION_URL','REVALIDATE_TOKEN','ANTHROPIC_API_KEY','LLM_PROVIDER','SCRAPER_SOURCES'){ Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
uv run python -m unittest discover tests
```
Expected: **318 tests** (312 baseline + 6 new), all pass (`OK`), with zero Node v24 tests skipped.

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
uv run python -c "from pathlib import Path; f='web/src/lib/globe-math.ts web/src/components/ThreeCanvas.tsx web/src/app/page.tsx tests/test_web_hygiene.py docs/contexts/task-ledger.md workflow/stages/02_build/output/build-report.md workflow/stages/01_spec/output/task-7.13-spec.md'.split(); print({p: Path(p).read_text(encoding='utf-8').count(chr(0x2014)) for p in f})"
```
Expected:
- Only Task 7.13 allowlisted files + bookkeeping + spec file appear.
- Every file's `U+2014` count is `0`.
- `web/package.json` and `web/package-lock.json` are untouched.
- No `git add`, `git commit`, or `git push`.

## Out of Scope (not to be changed in Task 7.13)

- Installing `cobe`, `@react-three/fiber`, or any new npm package.
- Loading external Earth map PNG/WebP textures or GeoJSON over the network.
- Modifying `/jobs`, `/analytics`, `/blueprints/[id]`, or any Python pipeline code.

## Needs the User (after Build & Review)

1. Review live visual verification of the `/` hero 3D dotted globe (desktop right-offset + mobile centered/dimmed + reduced-motion static frame) and explicitly approve `git commit` / `git push` once Stage 03 Review returns `APPROVED`.
