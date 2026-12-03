# Review Report: Task 7.16 (Remove KineticMarquee & Major Frame-Rate / GPU Smoothness Optimization)

- **Task ID**: 7.16
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/components/KineticMarquee.tsx` (deleted)
  - `web/src/app/page.tsx`
  - `web/src/components/ThreeCanvas.tsx`
  - `web/src/components/SpotlightCard.tsx`
  - `web/src/components/Navbar.tsx`
  - `web/src/components/MagneticCursor.tsx`
  - `web/src/components/ScrollReveal.tsx`
  - `web/src/components/SkillGapMatcher.tsx`
  - `web/src/components/BlueprintReader.tsx`
  - `tests/test_web_hygiene.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.16 ลบ `KineticMarquee` ออกจากหน้า `/` และปรับจูนคอขวด GPU fill-rate, multi-layer `backdrop-blur-xl` compositor, และ idle `requestAnimationFrame` ใน `ThreeCanvas.tsx`, `MagneticCursor.tsx`, `SpotlightCard.tsx`, `ScrollReveal.tsx`, `Navbar.tsx`, `SkillGapMatcher.tsx`, และ `BlueprintReader.tsx` พร้อมคงความสวยงามของพื้นหลัง obsidian, selective bloom, และ GLSL safety invariants ครบถ้วน การตรวจอิสระทุก Gate ผ่านสมบูรณ์ (339/339 tests, lint, build, scope, 0 em dash)

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายที่แก้ไขทั้ง 11 ไฟล์ ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore) และยืนยันการลบ `web/src/components/KineticMarquee.tsx`
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist 12 ไฟล์ (1 deleted, 9 edited, 2 bookkeeping) + `workflow/stages/01_spec/output/task-7.16-spec.md` เท่านั้น ไม่มีไฟล์นอก spec
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `web/src/app/globals.css`, `web/src/lib/turso.ts`, `web/src/lib/globe-math.ts`, `src/`, `main.py`, DB schema, `.github/workflows/`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **Marquee Removal & Hero (`web/src/app/page.tsx`)**:
  - ยืนยัน `web/src/components/KineticMarquee.tsx` ถูกลบจริง (`KINETIC_MARQUEE_EXISTS = False`) และไม่พบ reference/import ตกค้างทั่ว `web/src/` (`DANGLING_KINETIC_MARQUEE = []`)
  - Hero `<h1>` เพิ่ม `Portfolio{" "}` (`page.tsx:49`) ให้ข้อความเข้าถึงได้เป็น `"Portfolio Project Blueprints"` อย่างถูกต้อง
- **WebGL GPU Fill-Rate & Zero-GC Optimization (`web/src/components/ThreeCanvas.tsx`)**:
  - `computePixelRatio` จำกัด DPR ที่ `1` บนมือถือ และ `Math.min(window.devicePixelRatio || 1, 1.25)` บนเดสก์ท็อป (`:271-273, :765`)
  - ใช้ `antialias: false` และ `powerPreference: "default"` (`:279-280`)
  - ล็อก `composer.setPixelRatio(1)` (`:570, :771`) และตั้ง `UnrealBloomPass` เป็น half-resolution (`Math.max(1, Math.floor(width / 2))`, `Math.max(1, Math.floor(height / 2))`, `0.36 / 0.48 / 0.78`) ทั้งตอน init (`:573-576`) และใน `ResizeObserver` (`:773-776`)
  - ใช้ `tmpPacketPos = new THREE.Vector3()` ซ้ำใน `packet.curve.getPoint(t, tmpPacketPos)` (`:789, :929-930`) ลด GC ต่อเฟรม
  - คง GLSL invariants ครบ: `MEDIUMP_COUNT = 0`, `BAD_SMOOTHSTEPS = []`, `pow(max(..., 0.0001))` ครบ และ GPU disposal สมบูรณ์
- **Compositor & CSS Smoothness**:
  - ยืนยัน `backdrop-blur-xl = 0` ในทุกไฟล์เป้าหมาย (`SpotlightCard.tsx`, `page.tsx`, `SkillGapMatcher.tsx`, `BlueprintReader.tsx`, `ScrollReveal.tsx`, `MagneticCursor.tsx`, `Navbar.tsx`) และลบ `backdrop-blur-[2px]` ออกจาก top clearance veil ของ `Navbar.tsx` (คงเฉพาะ `backdrop-blur-md` บน floating Navbar pill)
  - ยืนยัน `transition-all = 0` ใน `SpotlightCard.tsx`, `page.tsx`, `Navbar.tsx`, `ScrollReveal.tsx`, และ `MagneticCursor.tsx`
  - `web/src/components/ScrollReveal.tsx:52-56` ใช้ `transition-[opacity,transform]` และติด `will-change-[opacity,transform]` เฉพาะตอนซ่อน (`!isVisible`) เพื่อไม่ค้าง compositor texture หลัง reveal
- **On-Demand Cursor Loop (`web/src/components/MagneticCursor.tsx`)**:
  - `ensureAnimating()` (`:62-66`) เริ่ม rAF เฉพาะเมื่อมีการขยับเมาส์หรือ `mouseleave` และหยุดตัวเองเมื่อเข้าใกล้จุดหมาย (`Math.abs(targetX - currentX) < 0.15 && Math.abs(targetY - currentY) < 0.15`, ตั้ง `animId = 0`, `:41-58`)
  - แคช `activeMagneticRect` (`:26, :86-94`) และ invalidate ผ่าน passive `"scroll"` listener (`:109-111, :131`) พร้อม cleanup ครบทุก listener และ rAF (`:136-145`)
- **Root Cause & Test Validity**:
  - อัปเดต baseline hygiene assertions 4 จุด และเพิ่ม `TestTask716MarqueeRemovalAndGpuSmoothnessHygiene` 5 ข้อใน `tests/test_web_hygiene.py:1886-1956` ที่ผูกตรงกับ diff ของ Task 7.16 และ fail บนโค้ดก่อนแก้ไขครบทุกข้อ

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `83/83` ข้อ (`OK`, 6.602s, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `339/339` ข้อ (`OK`, 37.889s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y, `/jobs` 1h/1y, `/analytics` 1h/1y, `/blueprints/[id]` SSG) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.16 รวม 12 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้วัด FPS และ GPU profiler จริงในเบราว์เซอร์หลัง deploy บน Vercel และไม่ได้รันคำสั่ง production หรือ `git commit`/`git push` ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.16 ผ่านทุก Verification & Quality Gate และสอดคล้องกับ spec และ repo invariants ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

None
