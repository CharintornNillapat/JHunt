# Review Report: Task 7.15 (Studio-Grade WebGL Post-Processing, Particle Physics, Kinetic UI & Navbar Overlap Fix)

- **Task ID**: 7.15
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/lib/webgl-events.ts` (new)
  - `web/src/components/MagneticCursor.tsx` (new)
  - `web/src/components/KineticMarquee.tsx` (new)
  - `web/src/components/RouteTransition.tsx` (new)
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
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.15 ยกระดับประสบการณ์ภาพและการโต้ตอบแบบ studio-grade โดยเพิ่ม WebGL Post-Processing (`EffectComposer` + `UnrealBloomPass` + Chromatic Aberration/Film Grain `ShaderPass` + `OutputPass`), mouse-repelling particles, UI-to-WebGL pulse bus (`webgl-events.ts`), `MagneticCursor`, `KineticMarquee`, `RouteTransition`, การ์ดกระจก Bento `±6.5deg` พร้อม `iridescent-border`, Editorial Hero แบบ soft radial vignette และ top clearance veil แก้ปัญหา Navbar ทับปุ่มตัวกรองตอนเลื่อน การตรวจอิสระทุก Gate ผ่านสมบูรณ์โดยไม่เพิ่ม dependency ใหม่

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 16 ไฟล์ใน allowlist ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist 16 ไฟล์ (12 modified + 4 new) + `workflow/stages/01_spec/output/task-7.15-spec.md` เท่านั้น ไม่มีไฟล์นอก spec
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `src/`, `main.py`, DB schema, `.github/workflows/`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **GLSL ES 1.00 / 3.00 Strict Audit (`web/src/components/ThreeCanvas.tsx`)**:
  - ตรวจ `smoothstep(edge0, edge1, x)` ทั้งหมด 9 จุด (`:91, :104, :105, :112, :113, :158, :163, :164`): ทุกจุดมี `edge0 < edge1` (`BAD_SMOOTHSTEPS = []`) และคง `1.0 - smoothstep(0.30, 0.50, dist)` ที่ `:158`
  - ตรวจ `pow(base, exp)` ทั้งหมด 3 จุด (`:105, :114, :197`): ทุกจุด clamp ฐานด้วย `max(..., 0.0001)` ป้องกัน NaN บน strict GPU
  - `CHROMATIC_GRAIN_SHADER` (`:203-244`) clamp UV และ output color ใน `[0.0, 1.0]` และไม่มี external texture/CDN
- **Post-Processing Pipeline & Lifecycle (`web/src/components/ThreeCanvas.tsx`)**:
  - โหลด `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass`, `OutputPass` จาก `three/examples/jsm/postprocessing/` (`:6-10`)
  - ครอบการสร้างทั้ง `THREE.WebGLRenderer` (`:278-284`) และ `EffectComposer` (`:570-593`) ด้วย `try/catch` และ fallback ไป `renderer.render(scene, camera)` (`:595-601`)
  - รองรับ resize (`composer?.setSize(newW, newH)` ที่ `:767`) และ dispose GPU resource ครบทุกชิ้นใน `disposeResources()` (`:625-651`: `scene.traverse` geometry/material + `bloomPass?.dispose()`, `chromaPass?.dispose()`, `outputPass?.dispose()`, `composer?.dispose()`, `renderer.dispose()`, `renderer.forceContextLoss()`, ลบ canvas)
- **Event Bus & Listeners (`web/src/lib/webgl-events.ts`, `ThreeCanvas.tsx`)**:
  - `dispatchWebGLPulse` ตรวจ `typeof window === "undefined"` และ clamp `intensity` ให้อยู่ใน `[0.1, 1.0]`
  - `ThreeCanvas.tsx` ผูก `JHUNT_WEBGL_PULSE_EVENT` ที่ `:757` (หลัง `prefers-reduced-motion` early return) และถอด listener ครบทุกตัวใน cleanup (`:957-960`)
- **Zero React `#418` Hydration Risk, Motion & Print Safety**:
  - `web/src/components/MagneticCursor.tsx`: เริ่มด้วย `useState(false)` คืน `null` จนกว่าจะ mount บน `(pointer: fine)` และไม่เปิด `prefers-reduced-motion: reduce` ใน `useEffect`, ทำความสะอาด RAF + listeners + magnetic transform และติด `data-custom-cursor="true"` + `print:hidden`
  - `web/src/components/KineticMarquee.tsx`, `web/src/components/RouteTransition.tsx`, `web/src/components/SpotlightCard.tsx`: SSR-safe ทุกตัว, เคารพ `prefers-reduced-motion: reduce` (`motion-reduce:animate-none`, `motion-reduce:transform-none`), และ `SpotlightCard` จำกัด 3D tilt `±6.5deg` เฉพาะ `e.pointerType === "mouse"` พร้อม throttle `card-hover` pulse 200ms
  - `web/src/app/globals.css:174-176`: `@media print` ซ่อน `canvas`, `[data-custom-cursor]`, และ `.print\:hidden`
- **Observer Visual Fixes**:
  - `web/src/app/page.tsx`: ลบ `from-[#05070d]/85` scrim wall และ `border-b` seam แล้วใช้ `radial-gradient` vignette แบบนุ่มนวล, เพิ่ม editorial headline `.hero-stroke-text`, ปุ่ม CTA แบบ `data-magnetic` / `data-cursor`, `<KineticMarquee />`, และ `scroll-mt-24` บน `#catalog`
  - `web/src/components/BlueprintCatalog.tsx`: Bento featured card (`lg:col-span-2` + `Featured` badge), `data-cursor="VIEW"`, และ `filter-change` WebGL pulse
  - `web/src/components/Navbar.tsx:48-51`: เพิ่ม top clearance veil `fixed top-0 inset-x-0 h-20 ... z-40` ด้านหลัง `sticky top-3 z-50` floating glass pill แก้ปัญหาซ้อนทับปุ่ม `All` ตอนเลื่อน และคงลิงก์ `/jobs` (`:41`)
- **Root Cause & Test Validity**:
  - เทสใหม่ทั้ง 6 ข้อใน `tests/test_web_hygiene.py` (`TestStudioVisualOverhaulHygiene`) ทดสอบ post-processing + particle repulsion + pulse bus, `webgl-events.ts`, `globe-math.ts` route moods, `SpotlightCard` `±6.5deg` + `iridescent-border`, `MagneticCursor`/`RouteTransition`/`Navbar` overlap guard, และ Editorial Hero/`KineticMarquee`/Bento grid โดย fail บนโค้ดก่อน Task 7.15 ครบทั้ง 6 ข้อ

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `74/74` ข้อ (`OK`, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `330/330` ข้อ (`OK`, 29.522s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y, `/jobs` 1h/1y, `/analytics` 1h/1y, `/blueprints/[id]` SSG) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.15 รวม 17 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้เปิดตรวจสอบการเรนเดอร์ WebGL post-processing, particle repulsion, magnetic cursor, Bento grid, และ navbar scroll overlap จริงในเบราว์เซอร์ และไม่ได้รันคำสั่ง production หรือ `git commit`/`git push` ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.15 ผ่านทุก Verification & Quality Gate และสอดคล้องกับ spec, GLSL ES 1.00/3.00 strictness, และ repo invariants ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

None
