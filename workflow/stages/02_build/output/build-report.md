# Build Report: Task 7.17

- **Task ID**: `7.17`
- **Status**: `BUILT`
- **Spec**: `workflow/stages/01_spec/output/task-7.17-spec.md`
- **Ledger**: `docs/contexts/task-ledger.md`

## 1. Summary of Changes (6-File Allowlist)

### Created
- `web/src/components/IntroCurtain.tsx`: Added `"use client"` Theatrical Orbital Split Curtain intro overlay (~2.24s total) featuring:
  - Deterministic initial SSR/CSR state (`useState<IntroPhase>("loading")`) avoiding React `#418` hydration mismatches.
  - Single bounded `1480ms` `requestAnimationFrame` ignition loop updating `counterRef.current.textContent` (`00%` to `100%`) and `seamRef.current.style.transform` (`scaleX(...)`) directly on DOM refs with zero React per-frame `setState`.
  - Synchronized `dispatchWebGLPulse({ kind: "route-change", intensity: 1.0 })` when transitioning into `"splitting"`.
  - Composite-only HUD (`13.75°N 100.50°E · BKK HUB`, luminous `JHUNT`, counter, concentric dashed/arc rings) plus `pointer-events-none` during split and complete unmount (`return null`) after `760ms` (`560ms` on Skip) with `cancelAnimationFrame`, `clearTimeout`, and `keydown` cleanup.
  - Full `prefers-reduced-motion: reduce` dismissal in `useEffect`, instant `Skip` button (`min-h-[44px]`) and `Escape` handler, `z-[80]`, and `print:hidden`.

### Modified
- `web/src/app/layout.tsx`: Imported `IntroCurtain` and mounted `<IntroCurtain />` once inside `<body>` after `<MagneticCursor />` and before `<Navbar />` so it runs on fresh load/reload and does not replay across Next.js `<Link>` client transitions.
- `web/src/app/globals.css`: Added studio easing variables `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` in `:root`; added `@keyframes intro-orbit-spin`, `@keyframes intro-hud-enter` (`scale(0.94)`), `.intro-orbit-cw`, `.intro-orbit-ccw`, `.intro-hud-enter`, `.intro-curtain-top`, `.intro-curtain-bottom`, `.intro-curtain-top-open` (`translate3d(0, -102%, 0)`), and `.intro-curtain-bottom-open` (`translate3d(0, 102%, 0)`); added `.intro-curtain-root { display: none !important; }` inside `@media (prefers-reduced-motion: reduce)` and `[data-intro-curtain]` inside `@media print`.
- `tests/test_web_hygiene.py`: Added `INTRO_CURTAIN_FILE` and `TestTask717OrbitalSplitCurtainIntroHygiene` (5 hermetic tests covering layout mount, composite refs/zero blur/zero `scale(0)`, WebGL pulse dispatch & unmount cleanup, reduced motion/Escape/Skip/print hygiene, and `globals.css` studio easing/split keyframes).
- `docs/contexts/task-ledger.md`: Recorded completion entry for Task 7.17.
- `workflow/stages/02_build/output/build-report.md`: Updated Stage 02 build report for Task 7.17.

## 2. Test-First Proof of Failure & Verification Results

1. **Test-First Proof of Failure** (before implementing `IntroCurtain.tsx`, `layout.tsx`, or `globals.css`):
   - Command: `uv run python -m unittest tests.test_web_hygiene -v`
   - Result: `Ran 88 tests in 6.562s`, `FAILED (failures=5)` covering all 5 new tests in `TestTask717OrbitalSplitCurtainIntroHygiene`.
2. **Hygiene Tests + Frontend Lint & Build** (post implementation):
   - `uv run python -m unittest tests.test_web_hygiene`: `Ran 88 tests in 6.335s` -> `OK`.
   - `cd web; npm run lint`: exited `0` (0 errors, 0 warnings).
   - `cd web; npm run build`: exited `0` (`Compiled successfully in 2.8s`, `Finished TypeScript in 4.1s`, `10/10` static/dynamic routes built in `553ms`).
3. **Full Hermetic Python Test Suite** (post ledger edit, production env vars blanked):
   - Command: `uv run python -m unittest discover tests`
   - Result: `Ran 344 tests in 27.711s` -> `OK` (344/344 passed).

## 3. Unverified Items / Remaining Checks
- Live browser visual verification across reload, internal `<Link>` navigation, `Skip` / `Escape` interruption, `prefers-reduced-motion: reduce`, DOM unmount (`[data-intro-curtain] === null`), and 60fps smoothness on real desktop/mobile viewports (not launched during Stage 02 hermetic build).
- Stage 03 review (`JHunt Reviewer`) and user approval prior to any `git commit` or `git push`.
