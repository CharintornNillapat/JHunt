# Review Report: Task 7.13 (Igloo.inc + COBE 3D Dotted Globe Hero Upgrade)

- **Task ID**: 7.13
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03 - Re-Review)
- **Target files**:
  - `web/src/lib/globe-math.ts`
  - `web/src/components/ThreeCanvas.tsx`
  - `web/src/app/page.tsx`
  - `tests/test_web_hygiene.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

ผลการตรวจซ้ำ (Re-Review) สำหรับ Task 7.13 ยืนยันว่า JHunt Builder แก้ไขทั้งรายการ blocking (`smoothstep(0.30, 0.50, dist)` ที่ `web/src/components/ThreeCanvas.tsx:43`) และ non-blocking (`max(..., 0.0001)` ใน `pow()` ที่ `web/src/components/ThreeCanvas.tsx:77`) พร้อมเพิ่ม regression assertion ใน `tests/test_web_hygiene.py:1491-1501` ครบถ้วน และทุก Verification & Quality Gate ผ่านสมบูรณ์

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 6 ไฟล์ใน allowlist ของ Task 7.13 ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist 6 ไฟล์ + `workflow/stages/01_spec/output/task-7.13-spec.md` + `workflow/stages/03_review/output/task-7.13-review.md` เท่านั้น ไม่มีไฟล์นอก spec
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `src/`, `main.py`, DB schema, `.github/workflows/`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **Math, Shader & Lifecycle Audit**:
  - `web/src/lib/globe-math.ts`: pure zero-import erasable TS ถูกต้อง, พิกัด `BANGKOK_HUB` (`13.7563, 100.5018`) + 5 global tech hubs, `computeInitialGlobeRotation()` หมุน Bangkok มาอยู่ฝั่ง `+Z` หันเข้าหากล้องอย่างแม่นยำ, `generateFibonacciSpherePoints()` deterministic, และ `computeArcControlPoint()` รองรับ antipodal fallback
  - `web/src/components/ThreeCanvas.tsx`:
    - **Blocking Fix Verified**: `:43` แก้เป็น `float alphaCircle = 1.0 - smoothstep(0.30, 0.50, dist);` และตรวจ regex ทุก `smoothstep()` ทั้งไฟล์ (`(0.30, 0.50)`, `(0.15, 0.85)`, `(0.55, 1.0)`) ยืนยันไม่มี `edge0 >= edge1` เหลืออยู่
    - **Non-blocking Fix Verified**: `:77` แก้เป็น `float fresnel = pow(max(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 0.0001), 3.0);`
    - Lifecycle & Resilience: `try/catch` รอบ `new THREE.WebGLRenderer(...)` (`:104-112`), `prefers-reduced-motion: reduce` เรนเดอร์ 1 เฟรมนิ่งแล้วคืน `disposeResources` โดยไม่เริ่ม `requestAnimationFrame` (`:354-357`), `IntersectionObserver` + `document.visibilitychange` หยุด loop (`:429-454`), `disposeResources()` ไล่ dispose geometry/material ทุกชิ้น + `renderer.dispose()` + `renderer.forceContextLoss()` + ลบ canvas (`:329-351`), `FogExp2` + ambient motes, heavy damped mouse lerp `0.045`, ไม่มี external texture/URL
  - `web/src/app/page.tsx`: เพิ่ม `isolate` (`:35`), `ThreeCanvas` อยู่ที่ `z-0` (`ThreeCanvas.tsx:473`, `page.tsx:21`), left-side scrim `z-[5]` (`:37-40`), Hero copy `relative z-10` (`:42`), คง `export const revalidate = 3600`
- **Root Cause & Test Validity**:
  - เทสทั้ง 6 ข้อใน `tests/test_web_hygiene.py:1363-1523` (`TestGlobeMathBehavior` 3 ข้อ + `TestThreeCanvasIglooCobeHygiene` 3 ข้อ รวมถึง regression check `edge0 < edge1` ที่ `:1491-1501`) พึ่งพา diff ของ Task 7.13 โดยตรงและจะ fail บนโค้ดเดิมหรือหากมีการย้อนกลับใช้ `smoothstep(high, low, x)`

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `62/62` ข้อ (`OK`, 5.912s, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `318/318` ข้อ (`OK`, 33.413s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.13 รวม 7 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้เปิดตรวจสอบการเรนเดอร์ WebGL จริงในเบราว์เซอร์ (Desktop/Mobile/reduced-motion) และไม่ได้รันคำสั่ง production หรือ `git commit`/`git push` ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.13 ผ่านทุก Verification & Quality Gate และสอดคล้องกับ spec และ repo invariants ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking คงค้าง

## 6. Rule Candidates

- In custom GLSL shaders (`ThreeCanvas.tsx`), always pass strictly increasing edges (`edge0 < edge1`) to `smoothstep()` (use `1.0 - smoothstep(low, high, x)` instead of `smoothstep(high, low, x)`) to avoid WebGL 1/2 undefined behavior.
