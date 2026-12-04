# Task 7.17 Specification: Theatrical Orbital Split Curtain Website Intro (~2.2s)

## 1. Metadata & References
- **Task ID**: `7.17`
- **Date**: `2026-04-17`
- **Repo Baseline**: `cbf9833` (post-Task 7.16, 339 hermetic tests passing)
- **Stage**: `01_spec` (Read-Only Specifier & Planner)
- **Strict File Allowlist**:
  - **New**:
    - `web/src/components/IntroCurtain.tsx`
  - **Edit (Code & Tests)**:
    - `web/src/app/layout.tsx`
    - `web/src/app/globals.css`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping (Stage 02 only)**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Explicitly Untouched / Out of Scope**:
  - `web/package.json`, `web/package-lock.json` (zero new npm dependencies)
  - `web/src/lib/webgl-events.ts`, `web/src/components/ThreeCanvas.tsx`, `web/src/app/page.tsx`
  - `src/`, `main.py`, `notifier.py`, Turso DB schema/data, `.github/workflows/`
- **Relevant Skills & References**:
  - `animation-performance`, `animate`, `emil-design-eng`, `impeccable`, `antislop`
  - `AGENTS.md`, `workflow/stages/01_spec/CONTEXT.md`, `docs/contexts/task-ledger.md`, `HANDOFF.md`

---

## 2. Goal
Add a 60fps, GPU composite-only Theatrical Orbital Split Curtain intro animation (~2.2s) mounted once in `web/src/app/layout.tsx` that plays on every fresh page load/refresh, synchronizes a WebGL pulse shockwave into the live 3D Bangkok Globe as the curtains split, supports instant `Skip` / `Escape` and `prefers-reduced-motion`, and unmounts completely with zero residual DOM/CPU/GPU overhead.

---

## 3. Engineering & antislop Protocol Compliance
- **Zero em dash (`U+2014`)**: No `U+2014` characters in code, comments, strings, tests, or docs.
- **100% Free Tier & Zero New Dependencies**: Pure React / Next.js / Tailwind CSS / CSS keyframes. `web/package.json` remains untouched.
- **60fps Composite-Only Animation (`animation-performance` / `emil-design-eng`)**:
  - Animate ONLY `transform` and `opacity` (NO `width`/`height`/`top`/`left`, NO `backdrop-blur`, NO `transition-all`, NO `scale(0)` or `scale-0`; start HUD entrance scale at `0.94`).
  - Use exact studio easing tokens in `web/src/app/globals.css`:
    - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for entrances/exits.
    - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` for the split curtain slide (`translate3d(0, -102%, 0)` and `translate3d(0, 102%, 0)`).
  - Update the `00%` to `100%` telemetry counter and horizontal seam `scaleX(...)` via direct DOM refs (`counterRef.current.textContent`, `seamRef.current.style.transform`) inside a single bounded `requestAnimationFrame` loop lasting `1480ms` (ZERO React `setState` calls per frame).
  - Unmount completely (`return null`) once finished (~2.24s) so 0 DOM nodes, 0 timers, 0 rAF callbacks, and 0 listeners remain.
- **Synchronized WebGL Shockwave (Exact Existing API)**:
  - Reuse `dispatchWebGLPulse` from `web/src/lib/webgl-events.ts` with the exact `WebGLPulseDetail` interface:
    `dispatchWebGLPulse({ kind: "route-change", intensity: 1.0 })`.
  - Note: `web/src/lib/webgl-events.ts:10-14` defines `WebGLPulseDetail` as `{ kind: WebGLPulseKind; intensity: number; count?: number }` (there is no `constellationAccent` field). Passing `intensity: 1.0` sets `targetPulse = 1.0` in `ThreeCanvas.tsx:750`, which surges Fresnel bloom, aurora/rays, chromatic aberration, and particle repulsion without touching `webgl-events.ts` or `ThreeCanvas.tsx`.
- **SSR / Hydration / Accessibility / Interruptibility Safety**:
  - Zero React `#418` hydration mismatch: initial state `useState<IntroPhase>("loading")` renders identically on server and client (no `window` or `matchMedia` branching in render).
  - `prefers-reduced-motion: reduce`: checked inside `useEffect` (dismisses via `requestAnimationFrame(() => setPhase("done"))` to satisfy React 19 effect lint rules) AND hidden immediately via CSS `@media (prefers-reduced-motion: reduce)` `.intro-curtain-root { display: none !important; }` to prevent any flash before hydration.
  - Interruptible anytime: clicking the bottom-right `Skip` button (`min-h-[44px]`) or pressing `Escape` immediately triggers the split + WebGL pulse and unmounts cleanly, canceling all active rAF/timers.
  - Apply `pointer-events-none` immediately when `phase === "splitting"` so page interaction is unblocked while the curtains slide open.
  - Layer at `z-[80]` (above `Navbar` `z-50` and `MagneticCursor` `z-[70]`) and hide on print (`print:hidden` + `@media print` `[data-intro-curtain]`).
- **Windows & Test Invariants**:
  - All Python file reads in `tests/test_web_hygiene.py` use `pathlib.Path` + `encoding="utf-8"`.
  - All tests remain 100% hermetic (no network, no Turso/Gemini/Telegram env vars).

---

## 4. Current Behavior (Evidence)
- `web/src/app/layout.tsx:77-84`: `RootLayout` mounts `<GlobalWebGLStage />`, `<MagneticCursor />`, `<Navbar />`, and `<RouteTransition>{children}</RouteTransition>`. There is currently no website entry intro curtain component.
- `web/src/lib/webgl-events.ts:3-31`: Exports `WebGLPulseKind` (`"card-hover" | "skill-change" | "cta-hover" | "route-change" | "filter-change"`), `WebGLPulseDetail` (`{ kind, intensity, count? }`), and SSR-safe `dispatchWebGLPulse(detail)` clamping `intensity` to `[0.1, 1.0]`.
- `web/src/components/ThreeCanvas.tsx:746-758`: Listens to `JHUNT_WEBGL_PULSE_EVENT` and sets `targetPulse = Math.min(1.0, Math.max(targetPulse, detail.intensity || 0.45))`.
- `web/src/app/globals.css:4-7,143-178`: Defines `--background`/`--foreground` in `:root`, `@media (prefers-reduced-motion: reduce)`, and `@media print` (hiding `canvas`, `[data-custom-cursor]`, `.print\:hidden`), but does not yet define `--ease-out`, `--ease-in-out`, or orbital split curtain classes/keyframes.
- `tests/test_web_hygiene.py:1886-1959`: Currently ends at `TestTask716MarqueeRemovalAndGpuSmoothnessHygiene` (339 total tests across `tests/`).

---

## 5. Proposed Changes (File-by-File Plan)

### 5.1 Create `web/src/components/IntroCurtain.tsx`
- `"use client";` component exporting `default function IntroCurtain()`.
- **State & Refs**:
  - `type IntroPhase = "loading" | "splitting" | "done";`
  - `const [phase, setPhase] = useState<IntroPhase>("loading");`
  - `const phaseRef = useRef<IntroPhase>("loading");`
  - `const counterRef = useRef<HTMLSpanElement>(null);`
  - `const seamRef = useRef<HTMLDivElement>(null);`
  - `const splitActionRef = useRef<((fromSkip?: boolean) => void) | null>(null);`
- **Constants**:
  - `const IGNITION_MS = 1480;`
  - `const UNMOUNT_DELAY_MS = 760;` (720ms split transition + 40ms buffer; ~2.24s total)
  - `const SKIP_UNMOUNT_DELAY_MS = 560;`
- **Lifecycle (`useEffect`, `[]`)**:
  - If `window.matchMedia("(prefers-reduced-motion: reduce)").matches`:
    - Set `phaseRef.current = "done"`.
    - Schedule `const reduceRaf = requestAnimationFrame(() => setPhase("done"));`
    - Return `() => cancelAnimationFrame(reduceRaf);`.
  - Define `triggerSplit(fromSkip = false)`:
    - If `phaseRef.current !== "loading"` return.
    - Set `phaseRef.current = "splitting"`.
    - If `rafId` is active, call `cancelAnimationFrame(rafId); rafId = 0;`.
    - Snap DOM refs: if `counterRef.current`, set `counterRef.current.textContent = "100%"`; if `seamRef.current`, set `seamRef.current.style.transform = "scaleX(1)"`.
    - Fire shockwave: `dispatchWebGLPulse({ kind: "route-change", intensity: 1.0 });`.
    - Call `setPhase("splitting")`.
    - Start `unmountTimer = window.setTimeout(() => { phaseRef.current = "done"; setPhase("done"); }, fromSkip ? SKIP_UNMOUNT_DELAY_MS : UNMOUNT_DELAY_MS);`.
  - Store `splitActionRef.current = triggerSplit;`
  - Attach `keydown` listener: if `e.key === "Escape"`, call `triggerSplit(true)`.
  - Run bounded rAF `tick(now: number)`:
    - `const elapsed = Math.max(0, now - startTime);`
    - `const raw = Math.min(1, elapsed / IGNITION_MS);`
    - `const eased = 1 - Math.pow(1 - raw, 3);`
    - `const pct = Math.min(100, Math.round(eased * 100));`
    - Update `counterRef.current.textContent = `${String(pct).padStart(2, "0")}%`` and `seamRef.current.style.transform = `scaleX(${eased.toFixed(4)})``.
    - If `raw < 1`: `rafId = requestAnimationFrame(tick);`
    - Else: `rafId = 0; triggerSplit(false);`.
  - Cleanup on unmount: cancel `rafId`, `window.clearTimeout(unmountTimer)`, remove `keydown` listener, clear `splitActionRef.current = null`.
- **Render**:
  - If `phase === "done"`, `return null;`.
  - Root container:
    - `data-intro-curtain={phase}`
    - `aria-hidden={phase === "splitting"}`
    - `className={cn("intro-curtain-root fixed inset-0 z-[80] overflow-hidden select-none print:hidden", phase === "splitting" ? "pointer-events-none" : "pointer-events-auto")}`
  - Top curtain panel (`inset-x-0 top-0 h-1/2 bg-[#05070d] border-b border-cyan-400/20 intro-curtain-top` + `intro-curtain-top-open` when splitting).
  - Bottom curtain panel (`inset-x-0 bottom-0 h-1/2 bg-[#05070d] border-t border-cyan-400/20 intro-curtain-bottom` + `intro-curtain-bottom-open` when splitting).
  - Horizontal split seam (`top-1/2 inset-x-0 h-px origin-center`, `ref={seamRef}`, initial `style={{ transform: "scaleX(0)" }}`, cyan luminous gradient, fades `opacity-0` on `splitting`).
  - Centered Orbital HUD (`intro-hud-enter`, transitions `opacity` and `transform` to `opacity-0 scale-[0.96]` on `splitting`):
    - Concentric orbital rings (`intro-orbit-cw` outer dashed ring + `intro-orbit-ccw` inner ring, pure `transform`).
    - Luminous `JHUNT` wordmark.
    - `00%` to `100%` counter `<span ref={counterRef}>00%</span>` (`tabular-nums font-mono`).
    - Bangkok coordinates `13.75°N 100.50°E` + `BKK HUB`.
  - Bottom-right `Skip` button (`type="button"`, `onClick={() => splitActionRef.current?.(true)}`, `aria-label="Skip intro animation"`, `min-h-[44px]`, fades `opacity-0` on `splitting`, NO `backdrop-blur`, NO `transition-all`).

### 5.2 Edit `web/src/app/layout.tsx`
- Import `IntroCurtain from "@/components/IntroCurtain";`.
- Render `<IntroCurtain />` inside `<body>` once (right after `<MagneticCursor />` and before `<Navbar />`), so it plays on every fresh page load/reload and does NOT replay on internal Next.js `<Link>` client-side navigations.

### 5.3 Edit `web/src/app/globals.css`
- Add studio easing custom properties inside `:root`:
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);`
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);`
- Add `@keyframes intro-orbit-spin`, `@keyframes intro-hud-enter` (starting at `scale(0.94)`), `.intro-orbit-cw`, `.intro-orbit-ccw`, `.intro-hud-enter`, `.intro-curtain-top`, `.intro-curtain-bottom`, `.intro-curtain-top-open` (`transform: translate3d(0, -102%, 0)`), and `.intro-curtain-bottom-open` (`transform: translate3d(0, 102%, 0)`).
- Inside `@media (prefers-reduced-motion: reduce)`: add `.intro-curtain-root { display: none !important; }`.
- Inside `@media print`: add `[data-intro-curtain]` to the hidden selector block.

### 5.4 Edit `tests/test_web_hygiene.py`
- Add `INTRO_CURTAIN_FILE = WEB_SRC / "components" / "IntroCurtain.tsx"`.
- Append `TestTask717OrbitalSplitCurtainIntroHygiene(unittest.TestCase)` with 5 hermetic tests (see Section 6). No existing tests need modification.

---

## 6. Hermetic Test Plan
All tests run offline via `uv run python -m unittest discover tests` with zero network calls and no external env vars. Expected total test count after Task 7.17: **344 tests** (339 existing + 5 new).

### New Tests in `TestTask717OrbitalSplitCurtainIntroHygiene` (`tests/test_web_hygiene.py`)
1. `test_intro_curtain_exists_and_mounted_once_in_root_layout`
   - **Asserts**: `INTRO_CURTAIN_FILE.exists()` is `True`; `layout.tsx` imports `IntroCurtain` and renders `<IntroCurtain`; `page.tsx` does NOT reference `IntroCurtain`.
   - **Fails on current code (`cbf9833`)**: `IntroCurtain.tsx` does not exist and `layout.tsx` does not import/mount it.
2. `test_intro_curtain_uses_composite_only_refs_and_zero_blur_or_scale_zero`
   - **Asserts**: `IntroCurtain.tsx` contains `"use client"`, `counterRef`, `seamRef`, `textContent`, `scaleX(`, `13.75`, `100.50`, `JHUNT`; does NOT contain `backdrop-blur`, `transition-all`, `scale(0)`, or `scale-0`.
   - **Fails on current code (`cbf9833`)**: `IntroCurtain.tsx` does not exist.
3. `test_intro_curtain_dispatches_webgl_pulse_and_unmounts_cleanly`
   - **Asserts**: `IntroCurtain.tsx` imports `dispatchWebGLPulse`, calls `dispatchWebGLPulse` with `intensity: 1.0`, unmounts via `return null`, cleans up with `cancelAnimationFrame` and `clearTimeout`, and applies `pointer-events-none` when splitting.
   - **Fails on current code (`cbf9833`)**: `IntroCurtain.tsx` does not exist.
4. `test_intro_curtain_supports_reduced_motion_escape_skip_and_print_hidden`
   - **Asserts**: `IntroCurtain.tsx` checks `prefers-reduced-motion: reduce`, handles `"Escape"`, renders a `Skip` button with `min-h-[44px]`, uses `z-[80]` and `print:hidden`.
   - **Fails on current code (`cbf9833`)**: `IntroCurtain.tsx` does not exist.
5. `test_globals_css_defines_studio_easing_split_curtain_and_reduced_motion_hide`
   - **Asserts**: `globals.css` defines `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `translate3d(0, -102%, 0)`, `translate3d(0, 102%, 0)`, `.intro-curtain-root` inside `@media (prefers-reduced-motion: reduce)`, and `[data-intro-curtain]` inside `@media print`.
   - **Fails on current code (`cbf9833`)**: none of these tokens or curtain rules exist in `globals.css`.

---

## 7. Verification Plan (PowerShell)
Run all checks from `C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt`:

```powershell
# 1. Run full hermetic Python test suite (expect 344 tests, 0 failures)
uv run python -m unittest discover tests

# 2. Lint and production build of Next.js web app (expect 0 errors, 0 warnings)
Set-Location 'C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\web'; npm run lint; npm run build

# 3. Verify zero em dashes (U+2014) in all new/modified files
Set-Location 'C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt'; Select-String -Path 'web\src\components\IntroCurtain.tsx','web\src\app\layout.tsx','web\src\app\globals.css','tests\test_web_hygiene.py' -Pattern ([char]0x2014)

# 4. Inspect git diff and status against strict allowlist
git diff --stat
git status --porcelain --untracked-files=all
```

### Manual / Post-Build Visual Verification (Optional for Stage 03 / User)
- Hard-reload `/` and verify the Orbital Split Curtain plays (~2.2s), counts `00%` to `100%`, displays `13.75°N 100.50°E` + `JHUNT`, fires the WebGL globe pulse on split, and unmounts completely (`document.querySelector('[data-intro-curtain]') === null`).
- Navigate via Navbar `<Link>` to `/jobs`, `/analytics`, and `/blueprints/[id]` and verify the intro does NOT replay.
- Press `Escape` or click `Skip` mid-intro and verify immediate clean split + unmount.
- Enable `prefers-reduced-motion: reduce` and verify zero intro flash.
