# Build Report: Task 7.13

- **Task ID**: 7.13
- **Status**: BUILT
- **Date**: 2026-12-03
- **Spec**: `workflow/stages/01_spec/output/task-7.13-spec.md`

## Files Changed (Strict Allowlist)

### Created
- `web/src/lib/globe-math.ts` (pure zero-import erasable TypeScript exporting `BANGKOK_HUB`, `TECH_HUBS`, `latLonToVector3`, `computeInitialGlobeRotation`, `generateFibonacciSpherePoints`, `computeArcControlPoint`)
- `workflow/stages/02_build/output/build-report.md` (this report)

### Modified
- `web/src/components/ThreeCanvas.tsx` (Igloo.inc + COBE 3D dotted globe, Fresnel crystalline atmosphere shell, `IcosahedronGeometry` geodesic wireframe, 2 orbit rings, Bangkok beacon + radar pulse, 5 `QuadraticBezierCurve3` orbital arcs + data packets, `FogExp2` + ambient motes, `0.045` damped mouse lerp, responsive desktop/mobile layout, `try/catch` WebGL fallback, static `prefers-reduced-motion: reduce` render, dual `IntersectionObserver` + `visibilitychange` pause, and full GPU disposal)
- `web/src/app/page.tsx` (isolated hero stacking context via `isolate`, `z-0` dynamic loading placeholder, `z-[5]` desktop left-side gradient scrim for hero copy contrast, keeping `revalidate = 3600` and Hero copy intact)
- `tests/test_web_hygiene.py` (appended 6 hermetic tests: `TestGlobeMathBehavior` + `TestThreeCanvasIglooCobeHygiene`)
- `docs/contexts/task-ledger.md` (marked Task 7.13 done `[x]`)

## Proof of Failure (Test-First)

Command run before creating `web/src/lib/globe-math.ts` or editing `web/src/components/ThreeCanvas.tsx` and `web/src/app/page.tsx`:

```powershell
uv run python -m unittest tests.test_web_hygiene -v
```

Result: `Ran 62 tests in 11.567s` / `FAILED (failures=6)`

Failing tests:
1. `TestGlobeMathBehavior.test_compute_arc_control_point_lifts_above_sphere_surface` (`Missing pure globe math module: web/src/lib/globe-math.ts`)
2. `TestGlobeMathBehavior.test_generate_fibonacci_sphere_points_is_deterministic_and_bounded` (`Missing pure globe math module: web/src/lib/globe-math.ts`)
3. `TestGlobeMathBehavior.test_lat_lon_to_vector3_places_bangkok_and_hubs_on_sphere_surface` (`Missing pure globe math module: web/src/lib/globe-math.ts`)
4. `TestThreeCanvasIglooCobeHygiene.test_home_page_isolates_hero_stacking_context_with_scrim` (`isolate` missing in `web/src/app/page.tsx`)
5. `TestThreeCanvasIglooCobeHygiene.test_three_canvas_handles_webgl_fallback_reduced_motion_visibility_and_disposal` (`try { ... new THREE.WebGLRenderer` missing in `web/src/components/ThreeCanvas.tsx`)
6. `TestThreeCanvasIglooCobeHygiene.test_three_canvas_uses_glsl_shaders_bangkok_hub_and_no_external_textures` (`globe-math` missing in `web/src/components/ThreeCanvas.tsx`)

## Verification Results

1. **Web Hygiene + Node v24 Tests (`tests.test_web_hygiene`)**:
   - Stage 03 Review regression check (Proof of Failure before fix): added GLSL `smoothstep` edge-order (`edge0 < edge1`) and `pow(..., 0.0001)` clamp assertions to `tests/test_web_hygiene.py`; running `TestThreeCanvasIglooCobeHygiene` failed `1/3` (`Ran 3 tests in 0.005s` -> `AssertionError: 0.5 not less than 0.3`).
   - Fix applied in `web/src/components/ThreeCanvas.tsx`: replaced `smoothstep(0.5, 0.30, dist)` with `1.0 - smoothstep(0.30, 0.50, dist)` (line 43) and clamped `pow(...)` base with `max(..., 0.0001)` in `ATMOSPHERE_FRAGMENT_SHADER` (line 77); confirmed no other `smoothstep` with `edge0 >= edge1` or unclamped `pow` exists.
2. **Web Lint & Production Build (`cd web; npm run lint; npm run build`)** (post-fix, blanked env):
   - `npm run lint`: exited `0` (0 errors, 0 warnings).
   - `npm run build`: exited `0` (compiled in 3.2s, TypeScript 6.0s, 10/10 static/SSG/dynamic routes built cleanly in 834ms).
3. **Full Hermetic Test Suite (`uv run python -m unittest discover tests`, post-fix, all production env vars blanked)**:
   - `Ran 318 tests in 31.617s` -> `OK` (zero network, zero live Turso writes).
4. **Em-dash Check (`U+2014`)**:
   - `0` occurrences across all Task 7.13 allowlisted files, `task-7.13-spec.md`, and `task-7.13-review.md`.

## Not Yet Verified / Needs User
- Live interactive WebGL visual verification in a real browser (Desktop right-offset globe + scrim contrast, Mobile centered dimmed globe + zero horizontal overflow, `prefers-reduced-motion: reduce` static frame).
- Stage 03 Review and explicit user approval before any `git commit` or `git push`.
