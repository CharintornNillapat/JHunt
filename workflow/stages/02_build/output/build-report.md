# Build Report: Task 7.14

- **Task ID**: 7.14
- **Status**: BUILT
- **Date**: 2026-12-03
- **Spec**: `workflow/stages/01_spec/output/task-7.14-spec.md`

## Files Changed (Strict Allowlist)

### Created
- `web/src/components/GlobalWebGLStage.tsx` (`"use client"` wrapper loading `ThreeCanvas` via `next/dynamic(..., { ssr: false })` cleanly inside Server Component `layout.tsx`)
- `web/src/components/ScrollReveal.tsx` (SSR-safe `IntersectionObserver` scroll-reveal component with `motion-reduce:` fallbacks and compositor-only opacity/transform animation)
- `workflow/stages/02_build/output/build-report.md` (this report)

### Modified
- `web/src/lib/globe-math.ts` (added `RouteMoodKey`, `RouteMood`, `ScrollCameraRig`, `getRouteMood()`, and `computeScrollCameraRig()`)
- `web/src/components/ThreeCanvas.tsx` (persistent `fixed inset-0 z-0 print:hidden` WebGL stage with `usePathname()` route mood lerping without context remount, Layer 0 clip-space domain-warped silk aurora + `uMouse`/`uMouseVel` cursor distortion + diagonal volumetric rays + 1/255 dither with strict `edge0 < edge1` `smoothstep` and `max(..., 0.0001)` `pow` clamping, scroll-choreographed 3D globe camera rig, `try/catch` WebGL fallback, static `prefers-reduced-motion: reduce` frame, `IntersectionObserver` + `visibilitychange` dual pause, and full resource disposal)
- `web/src/app/layout.tsx` (mounted `<GlobalWebGLStage />` once on `bg-[#05070d]`, removed static `-z-10` top beam, wrapped children in `relative z-10`)
- `web/src/app/globals.css` (added `.glass-surface` utility and `canvas { display: none !important; }` in `@media print`)
- `web/src/components/SpotlightCard.tsx` (upgraded to frosted glass `bg-[#0a0c12]/62 backdrop-blur-xl` + top specular edge + mouse-pointer-only `±2.5deg` 3D micro-tilt)
- `web/src/components/Navbar.tsx` (upgraded to floating glass pill header with scroll-reactive cyan rim glow, clean `JHunt` brand, preserved `/jobs` link)
- `web/src/app/page.tsx` (removed duplicate `ThreeCanvas`, preserved `isolate` + `z-[5]` desktop readability scrim, elevated to full-viewport editorial hero with `/jobs`, `/analytics`, `#catalog` CTAs and `<ScrollReveal>` around `<BlueprintCatalog />`)
- `web/src/app/jobs/page.tsx` (translucent header, glass CTA button, `<ScrollReveal>` around KPI cards and `<JobsExplorer />`)
- `web/src/app/analytics/page.tsx` (translucent header, `<ScrollReveal>` around KPI cards and `<AnalyticsWorkspace />`)
- `web/src/components/BlueprintReader.tsx` (translucent hero/footer/sticky subheader at `top-[74px]`, frosted summary bar, dark frosted `bg-[#090b10]/80 backdrop-blur-xl` reading card around `<article>`, frosted TOC)
- `tests/test_web_hygiene.py` (appended 6 hermetic tests: `TestGlobeMathScrollAndMoodBehavior` + `TestFullPageWebGLAndGlassUiHygiene`)
- `docs/contexts/task-ledger.md` (marked Task 7.14 done `[x]`)

Note on `web/src/app/blueprints/[id]/page.tsx`: inspected cleanly and left unmodified because it delegates 100% of rendering to `<BlueprintReader project={project} />` without opaque backgrounds or layout wrappers (preserving sticky header/TOC offsets).

## Proof of Failure (Test-First)

Command run before editing `web/` files or `web/src/lib/globe-math.ts`:

```powershell
uv run python -m unittest tests.test_web_hygiene -v
```

Result: `Ran 68 tests in 5.545s` / `FAILED (failures=6)`

Failing tests:
1. `TestFullPageWebGLAndGlassUiHygiene.test_layout_mounts_global_webgl_stage_and_home_has_no_duplicate_canvas`
2. `TestFullPageWebGLAndGlassUiHygiene.test_pages_and_globals_css_allow_full_page_webgl_and_hide_canvas_on_print`
3. `TestFullPageWebGLAndGlassUiHygiene.test_spotlight_card_and_scroll_reveal_implement_glassmorphism_and_reduced_motion`
4. `TestFullPageWebGLAndGlassUiHygiene.test_three_canvas_is_fixed_full_page_with_monopo_unicorn_uniforms_and_glsl_safety`
5. `TestGlobeMathScrollAndMoodBehavior.test_compute_scroll_camera_rig_clamps_progress_and_adapts_for_mobile`
6. `TestGlobeMathScrollAndMoodBehavior.test_get_route_mood_maps_all_routes_and_dims_blueprint_reader`

## Verification Results

1. **Web Hygiene + Node v24 Tests (`tests.test_web_hygiene`)**:
   - `Ran 68 tests in 5.315s` -> `OK` (all 6 new tests pass; 0 skipped).
2. **Web Lint & Production Build (`cd web; npm run lint; npm run build`)** (blanked env; verified only `.env.example` in `web/`):
   - `npm run lint`: exited `0` (0 errors, 0 warnings).
   - `npm run build`: exited `0` (compiled in 4.5s, TypeScript 6.4s, 10/10 static/SSG/dynamic routes built cleanly in 545ms).
3. **Full Hermetic Test Suite (`uv run python -m unittest discover tests`, all production env vars blanked)**:
   - `Ran 324 tests in 27.567s` -> `OK` (zero network, zero live Turso writes).
4. **Em-dash Check (`U+2014`)**:
   - `0` occurrences across all Task 7.14 allowlisted files and `task-7.14-spec.md`.

## Not Yet Verified / Needs User
- Live interactive browser visual verification across `/`, `/jobs`, `/analytics`, and `/blueprints/[id]` (desktop + mobile + scroll choreography + glass readability + reduced-motion static frame + print preview).
- Stage 03 Review and explicit user approval before any `git commit` or `git push`.
