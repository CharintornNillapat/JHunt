# Build Report: Task 7.16

- **Task ID**: `7.16`
- **Status**: `BUILT`
- **Spec**: `workflow/stages/01_spec/output/task-7.16-spec.md`
- **Ledger**: `docs/contexts/task-ledger.md`

## 1. Summary of Changes (12-File Allowlist)

### Deleted
- `web/src/components/KineticMarquee.tsx`: Removed unused/running marquee component and its CSS marquee keyframes.

### Modified (`web/`)
- `web/src/app/page.tsx`: Removed `parseTechStack` and `KineticMarquee` imports, `marqueeItems` / `resolvedMarquee`, and `<KineticMarquee ... />`; added accessible trailing space `Portfolio{" "}` inside Hero `<h1>`; removed `backdrop-blur-md` on Hero badge (`bg-cyan-950/80`) and replaced `backdrop-blur-xl` + `transition-all` across all 3 Hero CTAs with `bg-cyan-500/25 hover:bg-cyan-500/35`, `bg-[#0a0e18]/82 hover:bg-[#0e1424]/90`, and `transition-colors duration-150`.
- `web/src/components/ThreeCanvas.tsx`: Added `computePixelRatio` (`1` on mobile, `Math.min(window.devicePixelRatio || 1, 1.25)` on desktop), set `antialias: false` and `powerPreference: "default"`, locked `composer.setPixelRatio(1)`, moved `UnrealBloomPass` to half-resolution (`Math.floor(width / 2)`, `Math.floor(height / 2)`, strength `0.36`, radius `0.48`, threshold `0.78`) with matching `ResizeObserver` updates, applied 15% mobile beacon scale reduction (`beaconMobileScale = mobile ? 0.85 : 1.0`), and introduced pre-allocated `tmpPacketPos = new THREE.Vector3()` passed to `packet.curve.getPoint(t, tmpPacketPos)` while keeping shader precision and obsidian calibration intact.
- `web/src/components/SpotlightCard.tsx`: Replaced `backdrop-blur-xl` + `transition-all` with `bg-[#0a0e18]/82 border-white/[0.11]` and `transition-[transform,border-color,box-shadow]`.
- `web/src/components/Navbar.tsx`: Removed `backdrop-blur-[2px]` from the `h-24` clearance veil, downgraded the navbar pill blur from `backdrop-blur-xl` to `backdrop-blur-md` with `transition-[background-color,border-color,box-shadow]`, replaced `transition-all` on nav/GitHub links with explicit transitions, and preserved `aria-label="GitHub"`.
- `web/src/components/MagneticCursor.tsx`: Replaced `bg-[#070b14]/85 backdrop-blur-md` with `bg-[#070b14]/92`, added scroll-invalidated `activeMagneticRect` caching via a passive `"scroll"` listener, and switched to an on-demand `ensureAnimating()` rAF loop that stops when settled (`< 0.15`).
- `web/src/components/ScrollReveal.tsx`: Replaced `transition-all` and permanent `will-change` with `transition-[opacity,transform]` and conditional `will-change-[opacity,transform]` applied only while hidden.
- `web/src/components/SkillGapMatcher.tsx`: Removed `backdrop-blur-xl` and updated container styling to `bg-[#090d17]/88 border-white/[0.10]`.
- `web/src/components/BlueprintReader.tsx`: Removed `backdrop-blur-xl` and `backdrop-blur-md` across all 6 surface containers using dark studio surfaces (`#080b14/90`, `#090d17/88`, `#090d17/90`, `#070a12/88`).

### Modified (`tests/` & Bookkeeping)
- `tests/test_web_hygiene.py`: Updated 4 existing hygiene assertions and added `TestTask716MarqueeRemovalAndGpuSmoothnessHygiene` (5 new tests).
- `docs/contexts/task-ledger.md`: Recorded completion entry for Task 7.16.
- `workflow/stages/02_build/output/build-report.md`: Written for Stage 02 handoff.

## 2. Test-First Proof of Failure & Verification Results

1. **Test-First Proof of Failure** (before editing `web/`):
   - Command: `uv run python -m unittest tests.test_web_hygiene -v`
   - Result: `Ran 83 tests in 6.030s`, `FAILED (failures=9)` across 4 updated baseline assertions and 5 new tests in `TestTask716MarqueeRemovalAndGpuSmoothnessHygiene`.
2. **Full Hermetic Test Suite** (post code & ledger edits, production env vars blanked):
   - Command: `uv run python -m unittest discover tests`
   - Result: `Ran 339 tests in 30.451s` -> `OK` (339/339 passed).
3. **Frontend Static Checks** (`web/`):
   - `npm run lint`: exited `0` (0 errors, 0 warnings).
   - `npm run build`: exited `0` (`Compiled successfully in 1154ms`, `Finished TypeScript in 6.1s`, `10/10` static/dynamic routes built in `944ms`; only `.env.example` present in `web/`).

## 3. Unverified Items / Remaining Checks
- Live browser visual inspection and manual GPU/FPS smoothness profiling across desktop and mobile viewports (no live browser server launched during Stage 02 hermetic build).
- Stage 03 review (`JHunt Reviewer`) and user approval before any `git commit` or `git push`.
