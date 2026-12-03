# Task 7.16 Specification: Remove KineticMarquee & Major Frame-Rate / GPU Smoothness Optimization

## 1. Metadata & References
- **Task ID**: `7.16`
- **Date**: `2026-04-17`
- **Repo Baseline**: `0512005` (post-Task 7.15.1, 334 hermetic tests passing)
- **Stage**: `01_spec` (Read-Only Specifier & Planner)
- **Strict File Allowlist**:
  - **Delete**:
    - `web/src/components/KineticMarquee.tsx`
  - **Edit (Code & Tests)**:
    - `web/src/app/page.tsx`
    - `web/src/components/ThreeCanvas.tsx`
    - `web/src/components/SpotlightCard.tsx`
    - `web/src/components/Navbar.tsx`
    - `web/src/components/MagneticCursor.tsx`
    - `web/src/components/ScrollReveal.tsx`
    - `web/src/components/SkillGapMatcher.tsx`
    - `web/src/components/BlueprintReader.tsx`
    - `tests/test_web_hygiene.py`
  - **Bookkeeping (Stage 02 only)**:
    - `docs/contexts/task-ledger.md`
    - `workflow/stages/02_build/output/build-report.md`
- **Explicitly Untouched / Out of Scope**:
  - `web/package.json`, `web/package-lock.json` (zero new npm dependencies)
  - `web/src/app/globals.css` (keep `.glass-surface` and existing CSS keyframes intact so unrelated tests and print rules stay untouched)
  - `web/src/lib/globe-math.ts`, `web/src/lib/webgl-events.ts`, `web/src/components/BlueprintCatalog.tsx`
  - `src/`, `main.py`, `notifier.py`, Turso DB schema/data, `.github/workflows/`
- **Relevant Skills & References**:
  - `emil-design-eng`, `impeccable`, `taste-skill`, `antislop`, `surgical-patch`
  - `AGENTS.md`, `workflow/stages/01_spec/CONTEXT.md`, `docs/contexts/task-ledger.md`, `HANDOFF.md`

---

## 2. Goal
Remove the running `KineticMarquee` banner from the Home page and eliminate the primary WebGL GPU fill-rate, multi-layer `backdrop-blur-xl` compositor, and idle `requestAnimationFrame` bottlenecks across the web frontend so scrolling and pointer interactions run smoothly at high FPS while preserving the 8.8/10 studio obsidian visual aesthetic.

---

## 3. Engineering & antislop Protocol Compliance
- **Zero em dash (`U+2014`)**: No `U+2014` characters in code, comments, strings, tests, or docs.
- **100% Free Tier & Zero New Dependencies**: Pure Next.js / React / Three.js / Tailwind CSS edits. `web/package.json` remains untouched.
- **Visual Preservation (`emil-design-eng` / `impeccable` / `taste-skill`)**:
  - Keep the linear-space deep obsidian WebGL backdrop (`baseObsidian = vec3(0.0022, 0.0032, 0.0075)`), glowing Fresnel 3D globe, Bangkok hub beacon, orbital tech-hub arcs, selective bloom (`0.36 / 0.48 / 0.78`), subtle chromatic/film grain, and zero `precision mediump float;` shader overrides.
  - Keep `SpotlightCard` `+/-6.5deg` 3D tilt, `translateY(-6px)` lift, `280px` radial spotlight glow, top specular highlight, and `iridescent-border` hover sheen.
  - Replace expensive multi-layer `backdrop-blur-xl` over the live WebGL canvas with sleek translucent obsidian surfaces (`bg-[#0a0e18]/82` on cards/buttons, `bg-[#090d17]/88` to `bg-[#090d17]/90` on large reading/matcher panels), retaining `backdrop-blur-md` only on the single floating pill container in `Navbar.tsx`.
  - Replace broad `transition-all` with explicit GPU-friendly transition property lists (`transition-colors`, `transition-[transform,border-color,box-shadow]`, `transition-[opacity,transform]`, `transition-[background-color,border-color,box-shadow]`).
  - Remove permanent `will-change-[opacity,transform]` on revealed `ScrollReveal` nodes so the browser does not retain extra compositor textures after reveal.
- **GLSL & Hydration Safety Invariants**:
  - Every GLSL `smoothstep(a, b, x)` must maintain `a < b`.
  - Every GLSL `pow(base, exp)` must clamp `max(..., 0.0001)`.
  - Zero `precision mediump float;` overrides in `ThreeCanvas.tsx`.
  - Zero React `#418` hydration mismatch risk (`MagneticCursor` and `ScrollReveal` continue to gate browser-only APIs inside `useEffect`).
- **Windows & Test Invariants**:
  - All Python file reads in `tests/test_web_hygiene.py` use `pathlib.Path` + `encoding="utf-8"`.
  - All tests remain 100% hermetic (no network, no Turso/Gemini/Telegram credentials).

---

## 4. Current Behavior (Evidence)

1. **Running Marquee (`web/src/app/page.tsx` & `web/src/components/KineticMarquee.tsx`)**:
   - `web/src/app/page.tsx:4,7` imports `parseTechStack` and `KineticMarquee`.
   - `web/src/app/page.tsx:27-58` builds `marqueeItems` and `resolvedMarquee` solely for `<KineticMarquee items={resolvedMarquee} />` at `web/src/app/page.tsx:147`.
   - `web/src/components/KineticMarquee.tsx:66` renders an always-animating marquee strip with `backdrop-blur-md` directly over the live WebGL canvas.
   - `web/src/app/page.tsx:81-95` renders `Portfolio` and `Project Blueprints` in adjacent block `<span>` elements without a space character between them, causing screen readers and `textContent` to read `"PortfolioProject Blueprints"`.
   - `web/src/app/page.tsx:72,110,119,128` applies `backdrop-blur-md` on the Hero badge and `backdrop-blur-xl` + `transition-all` on all 3 Hero CTA buttons.

2. **WebGL GPU Fill-Rate & Per-Frame GC (`web/src/components/ThreeCanvas.tsx`)**:
   - `web/src/components/ThreeCanvas.tsx:271` caps `pixelRatio` at `2` on both desktop and mobile (`Math.min(window.devicePixelRatio || 1, 2)`), quadrupling fragment work on 2x displays for the full-screen FBM backdrop shader and post-processing passes.
   - `web/src/components/ThreeCanvas.tsx:275-279` sets `antialias: true` (wasted MSAA allocation when rendering into `EffectComposer`) and `powerPreference: "low-power"`.
   - `web/src/components/ThreeCanvas.tsx:568-576` runs `EffectComposer` at full `pixelRatio` and initializes `UnrealBloomPass` at full viewport `(width, height)`.
   - `web/src/components/ThreeCanvas.tsx:755-767` `ResizeObserver` does not update `pixelRatio` on breakpoint change, does not keep `composer.setPixelRatio(1)`, and does not resize `bloomPass` to half resolution.
   - `web/src/components/ThreeCanvas.tsx:912-915` calls `packet.curve.getPoint(t)` without a target vector inside `animate()`, allocating 5 new `THREE.Vector3` objects per frame (300 objects/sec at 60 FPS).
   - `web/src/components/ThreeCanvas.tsx:611,666,910` applies the same beacon and pulse opacity on mobile as desktop.

3. **Multi-Layer `backdrop-blur-xl` Over Live WebGL Canvas**:
   - `web/src/components/SpotlightCard.tsx:75` applies `backdrop-blur-xl` and `transition-all` on every card in the catalog, jobs, and analytics grids.
   - `web/src/components/Navbar.tsx:48,54,89,115` applies `backdrop-blur-[2px]` on the full-width `h-24` fixed gradient veil, `backdrop-blur-xl` + `transition-all` on the floating pill, and `transition-all` on nav links and the GitHub link.
   - `web/src/components/SkillGapMatcher.tsx:292` applies `backdrop-blur-xl` on the large matcher container.
   - `web/src/components/BlueprintReader.tsx:509,618,702,743,751,803` applies `backdrop-blur-xl` on 5 large containers (sticky sub-header, summary bar, mobile TOC, reading slab, desktop sticky TOC) and `backdrop-blur-md` on the footer.

4. **Always-On Cursor Loop & Layout Thrash (`web/src/components/MagneticCursor.tsx`)**:
   - `web/src/components/MagneticCursor.tsx:85-96,102` starts an unconditional 60 FPS `requestAnimationFrame` loop on mount that never pauses when the pointer is stationary.
   - `web/src/components/MagneticCursor.tsx:53-54` calls `activeMagneticEl.getBoundingClientRect()` on every `pointermove` event while hovering a `[data-magnetic]` element.
   - `web/src/components/MagneticCursor.tsx:135` applies `backdrop-blur-md` to the moving cursor pill.

5. **Permanent Layer Promotion (`web/src/components/ScrollReveal.tsx`)**:
   - `web/src/components/ScrollReveal.tsx:52` uses `transition-all` and keeps `will-change-[opacity,transform]` permanently applied even after `isVisible` becomes `true`.

6. **Existing Test Contracts (`tests/test_web_hygiene.py`)**:
   - `tests/test_web_hygiene.py:1668` asserts `"backdrop-blur-xl"` in `SpotlightCard.tsx`.
   - `tests/test_web_hygiene.py:1696` asserts `"backdrop-blur-xl"` in `BlueprintReader.tsx`.
   - `tests/test_web_hygiene.py:1805-1807` asserts `"KineticMarquee"` in `page.tsx` and `KINETIC_MARQUEE_FILE.exists()`.
   - `tests/test_web_hygiene.py:1870-1872` reads `KINETIC_MARQUEE_FILE` and asserts `"bg-[#06080f]/45"` and `"border-white/10"`.

---

## 5. Proposed Changes (File-by-File Plan)

### 5.1 Delete `web/src/components/KineticMarquee.tsx`
- Delete `web/src/components/KineticMarquee.tsx` completely.

### 5.2 Edit `web/src/app/page.tsx`
- Remove unused imports `parseTechStack` (line 4) and `KineticMarquee` (line 7).
- Remove `seenTokens`, `marqueeItems`, and `resolvedMarquee` (lines 27-58).
- Remove `<KineticMarquee items={resolvedMarquee} />` (line 147).
- Line 72 (Hero badge): replace `bg-cyan-950/60 backdrop-blur-md` with `bg-cyan-950/80` (no `backdrop-blur-md`).
- Line 84 (`<h1>` first line): change `Portfolio` to `Portfolio{" "}` so DOM text / screen readers read `"Portfolio Project Blueprints"` with a proper word separator while visual line wrapping remains identical.
- Lines 110, 119, 128 (Hero CTA buttons):
  - `#catalog` primary CTA: remove `backdrop-blur-xl` and `transition-all`; use `bg-cyan-500/25 hover:bg-cyan-500/35` and `transition-colors duration-150`.
  - `/jobs` and `/analytics` secondary CTAs: remove `backdrop-blur-xl` and `transition-all`; use `bg-[#0a0e18]/82 hover:bg-[#0e1424]/90` and `transition-colors duration-150`.

### 5.3 Edit `web/src/components/ThreeCanvas.tsx`
- Pixel ratio & renderer config (lines 270-286):
  - Replace `const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);` with:
    ```ts
    const computePixelRatio = (mobile: boolean) =>
      mobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
    let pixelRatio = computePixelRatio(currentIsMobile);
    ```
  - Update `new THREE.WebGLRenderer(...)`:
    ```ts
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: false,
      powerPreference: "default",
    });
    ```
- Post-processing half-resolution bloom (lines 566-579):
  - Set `composer.setPixelRatio(1);` (instead of `composer.setPixelRatio(pixelRatio);`).
  - Compute half-res bloom dimensions:
    ```ts
    const bloomWidth = Math.max(1, Math.floor(width / 2));
    const bloomHeight = Math.max(1, Math.floor(height / 2));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(bloomWidth, bloomHeight),
      0.36,
      0.48,
      0.78
    );
    ```
- Mobile beacon & pulse softening (~15%) (lines 604-618, 666, 910):
  - In `applyOpacityToSecondaryLayers`: `const beaconMobileScale = mobile ? 0.85 : 1.0;` and `beaconMaterial.opacity = 0.98 * globeOpacity * beaconMobileScale;`.
  - In `renderStaticFrame` (line 666): `pulseMaterial.opacity = 0.78 * mood.globeOpacity * (currentIsMobile ? 0.85 : 1.0);`.
  - In `animate` (line 910): `pulseMaterial.opacity = (1 - pulsePhase) * 0.8 * currentGlobeOpacity * (currentIsMobile ? 0.85 : 1.0);`.
- `ResizeObserver` update (lines 755-767):
  - Recompute `pixelRatio = computePixelRatio(currentIsMobile);`.
  - Update `renderer.setPixelRatio(pixelRatio);`, `dotsUniforms.uPixelRatio.value = pixelRatio;`, `renderer.setSize(newW, newH);`.
  - Update `composer?.setPixelRatio(1);`, `composer?.setSize(newW, newH);`, `bloomPass?.setSize(Math.max(1, Math.floor(newW / 2)), Math.max(1, Math.floor(newH / 2)));`.
  - Update `backdropUniforms.uResolution.value.set(newW * pixelRatio, newH * pixelRatio);`.
- Eliminate per-frame `Vector3` allocation (lines 776, 912-915):
  - Pre-allocate `const tmpPacketPos = new THREE.Vector3();` outside `animate()`.
  - Inside `animate()`:
    ```ts
    for (const packet of arcPackets) {
      const t = (elapsedSeconds * packet.speed + packet.phase) % 1;
      packet.curve.getPoint(t, tmpPacketPos);
      packet.mesh.position.copy(tmpPacketPos);
    }
    ```
- Do NOT alter GLSL shaders or introduce `precision mediump float;`.

### 5.4 Edit `web/src/components/SpotlightCard.tsx`
- Line 75: remove `backdrop-blur-xl` and `transition-all`.
- Use translucent dark obsidian surface with explicit transition properties:
  ```tsx
  "relative rounded-xl border border-white/[0.11] bg-[#0a0e18]/82 shadow-lg shadow-black/25 overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out group"
  ```
- Preserve all tilt (`6.5`, `translateY(-6px)`), spotlight glow (`280px`), `iridescent-border`, `onPointerMove`, `pointerType`, and `dispatchWebGLPulse` behavior.

### 5.5 Edit `web/src/components/Navbar.tsx`
- Line 48 (fixed top gradient veil): remove `backdrop-blur-[2px]`. Keep `fixed top-0 inset-x-0 h-24 bg-gradient-to-b from-[#05070d]/95 via-[#05070d]/65 to-transparent pointer-events-none z-40 print:hidden`.
- Line 54 (floating pill): downgrade `backdrop-blur-xl` to `backdrop-blur-md` and replace `transition-all` with `transition-[background-color,border-color,box-shadow]`.
- Line 89 (nav links): replace `transition-all` with `transition-colors`.
- Line 115 (GitHub link): replace `transition-all` with `transition-[background-color,border-color,color,transform]`. Keep `aria-label="GitHub"`.

### 5.6 Edit `web/src/components/MagneticCursor.tsx`
- Line 135 (label pill): remove `backdrop-blur-md`; replace `bg-[#070b14]/85 backdrop-blur-md` with `bg-[#070b14]/92`.
- Cache `[data-magnetic]` `DOMRect`:
  - Add `let activeMagneticRect: DOMRect | null = null;`.
  - Clear `activeMagneticRect = null;` in `resetMagnetic()`.
  - In `handlePointerMove`, only call `activeMagneticEl.getBoundingClientRect()` when `magneticEl !== activeMagneticEl` (on entry) or if `activeMagneticRect === null` (e.g., invalidated after scroll).
  - Add a passive `window` `"scroll"` listener (`const handleScrollInvalidate = () => { activeMagneticRect = null; };`) and remove it in cleanup so cached rects never go stale after scrolling.
- On-demand `requestAnimationFrame` loop:
  - Add `const ensureAnimating = () => { if (!animId) { animId = requestAnimationFrame(tick); } };`.
  - Do NOT call `animId = requestAnimationFrame(tick);` unconditionally on mount; instead call `ensureAnimating()` inside `handlePointerMove` and `handleMouseLeave`.
  - Inside `tick()`:
    - Compute `currentX += (targetX - currentX) * 0.34;` and `currentY += (targetY - currentY) * 0.34;` (keeps lerp factor `0.34 >= 0.30`).
    - If `Math.abs(targetX - currentX) < 0.15 && Math.abs(targetY - currentY) < 0.15`: snap `currentX = targetX; currentY = targetY;`, apply final transforms to `dotRef` and `ringRef`, set `animId = 0;`, and `return;` (stops rAF completely while pointer is idle).
    - Otherwise schedule `animId = requestAnimationFrame(tick);`.

### 5.7 Edit `web/src/components/ScrollReveal.tsx`
- Lines 52-54:
  - Replace `"transition-all duration-500 ease-out will-change-[opacity,transform]"` with `"transition-[opacity,transform] duration-500 ease-out"`.
  - Apply `will-change-[opacity,transform]` only while hidden:
    ```tsx
    isVisible
      ? "opacity-100 translate-y-0"
      : "opacity-0 translate-y-3.5 will-change-[opacity,transform]"
    ```

### 5.8 Edit `web/src/components/SkillGapMatcher.tsx`
- Line 292: remove `backdrop-blur-xl` and update container background/border to translucent obsidian:
  ```tsx
  className="p-4 sm:p-6 lg:p-8 border border-white/[0.10] bg-[#090d17]/88 rounded-2xl relative overflow-hidden"
  ```

### 5.9 Edit `web/src/components/BlueprintReader.tsx`
- Remove `backdrop-blur-xl` and `backdrop-blur-md` from all 6 containers over the live WebGL canvas and replace with translucent obsidian surfaces:
  - Line 509 (`<header>`): `bg-[#080b14]/90 border-b border-white/[0.08]` (no `backdrop-blur-xl`).
  - Line 618 (Summary Bar): `bg-[#090d17]/88 border border-white/[0.09]` (no `backdrop-blur-xl`).
  - Line 702 (Mobile TOC): `bg-[#090d17]/88 border border-white/[0.09]` (no `backdrop-blur-xl`).
  - Line 743 (Reading Slab): `bg-[#090d17]/90 border border-white/[0.08]` (no `backdrop-blur-xl`).
  - Line 751 (Desktop Sticky TOC `<aside>`): `bg-[#090d17]/88 border border-white/[0.09]` (no `backdrop-blur-xl`).
  - Line 803 (`<footer>`): `bg-[#070a12]/88 border-t border-white/[0.07]` (no `backdrop-blur-md`).

### 5.10 Edit `tests/test_web_hygiene.py`
- Update 4 existing tests whose assertions intentionally change in Task 7.16:
  1. `TestFullPageWebGLAndGlassUiHygiene.test_spotlight_card_and_scroll_reveal_implement_glassmorphism_and_reduced_motion`:
     - Replace `self.assertIn("backdrop-blur-xl", spotlight)` with `self.assertNotIn("backdrop-blur-xl", spotlight)` and `self.assertIn("bg-[#0a0e18]/82", spotlight)`.
  2. `TestFullPageWebGLAndGlassUiHygiene.test_pages_and_globals_css_allow_full_page_webgl_and_hide_canvas_on_print`:
     - Replace `self.assertIn("backdrop-blur-xl", reader)` with `self.assertNotIn("backdrop-blur-xl", reader)` and `self.assertIn("bg-[#090d17]/", reader)`.
  3. `TestStudioVisualOverhaulHygiene.test_editorial_hero_marquee_bento_grid_and_no_scrim_wall`:
     - Remove `"KineticMarquee"` from the `assertIn` loop on `home`; assert `self.assertNotIn("KineticMarquee", home)` and `self.assertFalse(KINETIC_MARQUEE_FILE.exists())`.
  4. `TestTask7151HotfixAndPolishHygiene.test_navbar_github_aria_label_frosted_marquee_featured_card_and_contrast`:
     - Remove the `KINETIC_MARQUEE_FILE.read_text(...)` block and assert `self.assertFalse(KINETIC_MARQUEE_FILE.exists())`.
- Add new test class `TestTask716MarqueeRemovalAndGpuSmoothnessHygiene(unittest.TestCase)` with 5 hermetic regression tests (see Section 6).

---

## 6. Hermetic Test Plan
All tests run offline via `uv run python -m unittest discover tests` with zero network calls and no external env vars. Expected total test count after Task 7.16: **339 tests** (334 existing + 5 new).

### New Tests in `TestTask716MarqueeRemovalAndGpuSmoothnessHygiene` (`tests/test_web_hygiene.py`)
1. `test_kinetic_marquee_removed_and_hero_h1_has_accessible_space`
   - **Asserts**: `KINETIC_MARQUEE_FILE.exists()` is `False`; `"KineticMarquee"` and `"parseTechStack"` are absent from `web/src/app/page.tsx`; `Portfolio{" "}` (or space separator before `Project Blueprints`) is present in `page.tsx`.
   - **Fails on current code (`0512005`)**: `KineticMarquee.tsx` currently exists, `page.tsx` imports `KineticMarquee` and `parseTechStack`, and `Portfolio` has no trailing space before `Project Blueprints`.
2. `test_three_canvas_gpu_fill_rate_caps_half_res_bloom_and_zero_packet_gc`
   - **Asserts**: `ThreeCanvas.tsx` contains `antialias: false`, `powerPreference: "default"`, `1.25` pixelRatio cap (and does NOT contain `Math.min(window.devicePixelRatio || 1, 2)`), `composer.setPixelRatio(1)`, half-res bloom (`Math.floor(width / 2)` and `bloomPass?.setSize(`), and `tmpPacketPos` passed to `packet.curve.getPoint(t, tmpPacketPos)`.
   - **Fails on current code (`0512005`)**: `ThreeCanvas.tsx` currently uses `antialias: true`, `powerPreference: "low-power"`, `pixelRatio` cap `2`, `composer.setPixelRatio(pixelRatio)`, full-res bloom, and `packet.curve.getPoint(t)`.
3. `test_compositor_heavy_backdrop_blur_xl_eliminated_from_cards_and_panels`
   - **Asserts**: `"backdrop-blur-xl"` is NOT in `SpotlightCard.tsx`, `Navbar.tsx`, `page.tsx`, `SkillGapMatcher.tsx`, or `BlueprintReader.tsx`; `"backdrop-blur-[2px]"` is NOT in `Navbar.tsx`; `"backdrop-blur-md"` IS retained in `Navbar.tsx` (single floating pill) and NOT in `page.tsx` or `BlueprintReader.tsx`.
   - **Fails on current code (`0512005`)**: all 5 files currently contain `backdrop-blur-xl`, and `Navbar.tsx` contains `backdrop-blur-[2px]`.
4. `test_magnetic_cursor_uses_on_demand_raf_cached_rect_and_no_backdrop_blur`
   - **Asserts**: `MagneticCursor.tsx` does NOT contain `backdrop-blur-md`, contains `bg-[#070b14]/92`, contains `activeMagneticRect`, contains `ensureAnimating`, and contains `< 0.15` idle stop threshold.
   - **Fails on current code (`0512005`)**: `MagneticCursor.tsx` currently has `backdrop-blur-md`, no `activeMagneticRect`, no `ensureAnimating`, and runs an unconditional rAF loop.
5. `test_scroll_reveal_and_cards_avoid_transition_all_and_permanent_will_change`
   - **Asserts**: `"transition-all"` is NOT in `ScrollReveal.tsx`, `SpotlightCard.tsx`, `Navbar.tsx`, or `page.tsx`; `ScrollReveal.tsx` contains `transition-[opacity,transform]` and applies `will-change-[opacity,transform]` only in the hidden branch (`opacity-0 translate-y-3.5 will-change-[opacity,transform]`).
   - **Fails on current code (`0512005`)**: all 4 files currently contain `transition-all`, and `ScrollReveal.tsx` permanently applies `will-change-[opacity,transform]`.

---

## 7. Verification Plan (PowerShell)
Run all checks from `C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt`:

```powershell
# 1. Run full hermetic Python test suite (expect 339 tests, 0 failures)
uv run python -m unittest discover tests

# 2. Lint and production build of Next.js web app (expect 0 errors, 0 warnings)
Set-Location 'C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt\web'; npm run lint; npm run build

# 3. Verify zero em dashes (U+2014) in all modified files
Set-Location 'C:\Users\MRmar\DeskBox\Folder\Mid years projects\JHunt'; Select-String -Path 'web\src\app\page.tsx','web\src\components\ThreeCanvas.tsx','web\src\components\SpotlightCard.tsx','web\src\components\Navbar.tsx','web\src\components\MagneticCursor.tsx','web\src\components\ScrollReveal.tsx','web\src\components\SkillGapMatcher.tsx','web\src\components\BlueprintReader.tsx','tests\test_web_hygiene.py' -Pattern ([char]0x2014)

# 4. Inspect git diff and status against strict allowlist
git diff --stat
git status --porcelain --untracked-files=all
```

### Manual / Post-Build Visual Verification (Optional for Stage 03 / User)
- Confirm `/` no longer renders the running marquee between Hero and Catalog, and Hero headline reads `"Portfolio Project Blueprints"` cleanly.
- Confirm smooth 60 FPS scroll & card hover tilt across `/`, `/jobs`, `/analytics`, and `/blueprints/[id]` with WebGL globe + selective bloom intact.
- Confirm `MagneticCursor` tracks smoothly on hover and stops rAF ticks when pointer is idle.
