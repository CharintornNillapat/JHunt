# Build Report: Task 7.15.1

- **Task ID**: 7.15.1
- **Status**: BUILT
- **Date**: 2026-12-03
- **Spec**: `workflow/stages/01_spec/output/task-7.15.1-spec.md`

## Files Changed (Strict Allowlist: 11 Files)

### Modified
- `web/src/components/ThreeCanvas.tsx` (P0: removed all 4 `precision mediump float;` declarations so Three.js injects matching shader precision for `uPulse` and all uniforms across vertex/fragment stages while preserving all `smoothstep` `edge0 < edge1` and `pow(max(..., 0.0001))` invariants; P1: switched `baseObsidian` to linear-space `vec3(0.0022, 0.0032, 0.0075)` and linearized mood colors `uColorA * uColorA` / `uColorB * uColorB`, raised `UnrealBloomPass` threshold to `0.78` with strength `0.36` and radius `0.48`, lowered `uGrainAmount` to `0.016`, and softened `FogExp2` density to `0.009`)
- `web/src/components/KineticMarquee.tsx` (P2: updated marquee strip to translucent frosted glass `bg-[#06080f]/45 backdrop-blur-md border-white/10` with softer `from-[#06080f]/65` edge fades)
- `web/src/components/BlueprintCatalog.tsx` (P2: added pure SSR-safe `extractProblemExcerpt()` helper; enriched the Featured `lg:col-span-2` Bento card with excerpt, 3-cell `Track`/`Domain`/`Level` highlight strip, up to 7 tech pills, and `/jobs?skills=` footer link)
- `web/src/components/MagneticCursor.tsx` (P2: increased ring follow lerp from `0.18` to `0.34` and removed `transform` from CSS `transition-[...]` so CSS transitions never fight rAF transforms)
- `web/src/components/Navbar.tsx` (P2: added `aria-label="GitHub"` on mobile/desktop GitHub link and expanded top clearance veil to `h-24` with `backdrop-blur-[2px]`)
- `web/src/app/page.tsx` (P2: raised `Scroll to explore blueprints` cue contrast to `text-zinc-200/90`)
- `web/src/app/analytics/page.tsx` (P2: raised intro subtitle contrast to `text-zinc-200/90`)
- `web/src/components/BlueprintReader.tsx` (P2: raised top published date contrast to `text-zinc-200`)
- `tests/test_web_hygiene.py` (appended 4 hermetic regression tests in `TestTask7151HotfixAndPolishHygiene`)
- `docs/contexts/task-ledger.md` (marked Task 7.15.1 done `[x]`)
- `workflow/stages/02_build/output/build-report.md` (this report)

## Proof of Failure (Test-First)

Command run before editing `web/` implementation files:

```powershell
uv run python -m unittest tests.test_web_hygiene -v
```

Result: `Ran 78 tests in 5.801s` / `FAILED (failures=4)`

Failing tests:
1. `TestTask7151HotfixAndPolishHygiene.test_three_canvas_has_zero_mediump_precision_overrides_in_shaders`
2. `TestTask7151HotfixAndPolishHygiene.test_three_canvas_uses_linear_obsidian_black_point_and_selective_bloom`
3. `TestTask7151HotfixAndPolishHygiene.test_magnetic_cursor_responsive_lerp_and_no_transform_transition_conflict`
4. `TestTask7151HotfixAndPolishHygiene.test_navbar_github_aria_label_frosted_marquee_featured_card_and_contrast`

## Verification Results

1. **Web Hygiene + Node v24 Tests (`tests.test_web_hygiene`)**:
   - `Ran 78 tests in 5.360s` -> `OK` (all 4 new tests pass; 0 skipped).
2. **Web Lint & Production Build (`cd web; npm run lint; npm run build`)** (blanked env; verified only `.env.example` in `web/`):
   - `npm run lint`: exited `0` (0 errors, 0 warnings).
   - `npm run build`: exited `0` (compiled in 3.3s, TypeScript 5.2s, 10/10 static/SSG/dynamic routes built cleanly in 450ms).
3. **Full Hermetic Test Suite (`uv run python -m unittest discover tests`, all production env vars blanked)**:
   - `Ran 334 tests in 26.180s` -> `OK` (zero network, zero live Turso writes).
4. **Em-dash Check (`U+2014`)**:
   - `0` occurrences across all 11 Task 7.15.1 allowlisted files and `task-7.15.1-spec.md`.

## Not Yet Verified / Needs User
- Live interactive browser console & visual verification on Vercel after Stage 03 Review (`APPROVED`) and explicit user approval for `git commit` / `git push` (specifically confirming zero `WebGL: INVALID_OPERATION` link errors and rich `#06080F` obsidian black-point + Featured Bento card + mobile GitHub `aria-label`).
