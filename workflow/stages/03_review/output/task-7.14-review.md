# Review Report: Task 7.14 (Full-Page WebGL Experience & Translucent Glass UI)

- **Task ID**: 7.14
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/components/GlobalWebGLStage.tsx` (new)
  - `web/src/components/ScrollReveal.tsx` (new)
  - `web/src/lib/globe-math.ts`
  - `web/src/components/ThreeCanvas.tsx`
  - `web/src/app/layout.tsx`
  - `web/src/app/globals.css`
  - `web/src/components/SpotlightCard.tsx`
  - `web/src/components/Navbar.tsx`
  - `web/src/app/page.tsx`
  - `web/src/app/jobs/page.tsx`
  - `web/src/app/analytics/page.tsx`
  - `web/src/components/BlueprintReader.tsx`
  - `tests/test_web_hygiene.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.14 ยกระดับ JHunt เป็น Full-Page Persistent WebGL Experience ที่ mount ครั้งเดียวใน `layout.tsx` ผ่าน `GlobalWebGLStage.tsx` (ผสาน clip-space flowing silk shader + cursor distortion + volumetric light rays + scroll-choreographed 3D dotted globe ที่ปรับ route mood แบบไม่ remount renderer) พร้อม Dynamic Glass UI (`SpotlightCard`, `ScrollReveal`, Floating Glass `Navbar`, Dark Frosted `BlueprintReader`) การตรวจอิสระทุก Gate ผ่านสมบูรณ์ทั้ง GLSL ES 1.00/3.00 strictness, SSR/hydration safety, scope, 0 em dash, 324/324 tests, `npm run lint`, และ `npm run build`

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 15 ไฟล์ที่ถูกสร้าง/แก้ไข ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist (13 modified + 2 new = 15 ไฟล์ อยู่ใน allowlist 16 ไฟล์ โดย `web/src/app/blueprints/[id]/page.tsx` ไม่จำเป็นต้องแก้เพราะ delegate ให้ `BlueprintReader`) + `workflow/stages/01_spec/output/task-7.14-spec.md` เท่านั้น ไม่มีไฟล์นอก spec
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `src/`, `main.py`, DB schema, `.github/workflows/`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **GLSL ES 1.00 / 3.00 Strict Audit (`web/src/components/ThreeCanvas.tsx`)**:
  - ตรวจ `smoothstep(edge0, edge1, x)` ทั้งหมด 9 จุด (`:81, :94, :95, :102, :103, :147, :152, :153`): ทุกจุดมี `edge0 < edge1` (`BAD_SMOOTHSTEPS = []`) และคง `1.0 - smoothstep(0.30, 0.50, dist)` ที่ `:147`
  - ตรวจ `pow(base, exp)` ทั้งหมด 3 จุด (`:95, :104, :180`): ทุกจุด clamp ฐานด้วย `max(..., 0.0001)` ป้องกัน NaN บน strict GPU
  - ไม่มี `TextureLoader` หรือ external URL/CDN ใน shader หรือ Three.js scene
- **WebGL Persistence & Lifecycle (`GlobalWebGLStage.tsx`, `layout.tsx`, `ThreeCanvas.tsx`)**:
  - `web/src/components/GlobalWebGLStage.tsx`: `"use client"` ที่โหลด `ThreeCanvas` ด้วย `dynamic(..., { ssr: false })` พร้อม fallback `fixed inset-0 z-0 bg-[#05070d] print:hidden`
  - `web/src/app/layout.tsx`: mount `<GlobalWebGLStage />` ครั้งเดียวบน `bg-[#05070d]` และครอบ `{children}` ด้วย `relative z-10`
  - `web/src/components/ThreeCanvas.tsx`: อัปเดต `moodRef.current = getRouteMood(pathname)` ใน `useEffect([pathname])` (`:199-204`) ขณะที่ WebGL setup อยู่ใน `useEffect(..., [])` (`:206-761`) จึงไม่ remount renderer เมื่อเปลี่ยนหน้า; มี `try/catch` รอบ `new THREE.WebGLRenderer(...)` (`:217-225`), `prefers-reduced-motion: reduce` เรนเดอร์ static frame 1 เฟรมแล้วคืน `disposeResources` (`:564-568`), `IntersectionObserver` + `visibilitychange` pause (`:733-746`), และ `disposeResources()` ไล่ `scene.traverse` dispose geometry/material ทุกชิ้น (รวม `backdropMesh` ที่ `:276`) + `renderer.dispose()` + `renderer.forceContextLoss()` + ลบ canvas (`:508-531`)
- **Glass UI, SSR/Hydration Safety & Print (`ScrollReveal.tsx`, `SpotlightCard.tsx`, Pages, `globals.css`)**:
  - `web/src/components/ScrollReveal.tsx`: SSR-safe (`useState(false)` ตรงกันทั้ง server/client, `IntersectionObserver` ใน `useEffect`, มี `motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:transition-none`)
  - `web/src/components/SpotlightCard.tsx`: `bg-[#0a0c12]/62 backdrop-blur-xl` พร้อม 3D micro-tilt `±2.5deg` เฉพาะ `e.pointerType === "mouse"` และปิดเมื่อ `prefers-reduced-motion: reduce`
  - `web/src/components/Navbar.tsx`: Floating Glass Pill คงลิงก์ `/jobs` และไม่มี `OBSIDIAN HUB // V2`
  - `web/src/app/page.tsx`: ลบ `ThreeCanvas` ซ้ำ, คง `revalidate = 3600`, `isolate`, left-side scrim `z-[5]`, Editorial Hero + CTA (`/jobs`, `/analytics`, `#catalog`), และ `<ScrollReveal>`
  - `web/src/app/jobs/page.tsx`, `web/src/app/analytics/page.tsx`: header โปร่งแสง + `<ScrollReveal>`
  - `web/src/components/BlueprintReader.tsx`: sticky subheader `top-[74px]` และ dark frosted reading card `bg-[#090b10]/80 backdrop-blur-xl`
  - `web/src/app/globals.css`: เพิ่ม `.glass-surface` และซ่อน `canvas` ใน `@media print`
- **Root Cause & Test Validity**:
  - เทสใหม่ทั้ง 6 ข้อใน `tests/test_web_hygiene.py` (`TestGlobeMathScrollAndMoodBehavior` 2 ข้อ + `TestFullPageWebGLAndGlassUiHygiene` 4 ข้อ) ทดสอบ `getRouteMood()`, `computeScrollCameraRig()`, `GlobalWebGLStage`/`layout.tsx`, `globals.css`, `SpotlightCard`/`ScrollReveal`, และ GLSL safety/uniforms ใน `ThreeCanvas.tsx` โดยตรง และ fail บนโค้ดเดิมครบทั้ง 6 ข้อ

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `68/68` ข้อ (`OK`, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `324/324` ข้อ (`OK`, 28.728s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y, `/jobs` 1h/1y, `/analytics` 1h/1y, `/blueprints/[id]` SSG) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.14 รวม 16 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้เปิดตรวจสอบการเรนเดอร์ WebGL และ glassmorphism จริงในเบราว์เซอร์ (Desktop/Mobile/scroll choreography/reduced-motion/print preview) และไม่ได้รันคำสั่ง production หรือ `git commit`/`git push` ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.14 ผ่านทุก Verification & Quality Gate และสอดคล้องกับ spec, GLSL ES 1.00/3.00 strictness, และ repo invariants ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

None
