# Review Report: Task 7.17 (Theatrical Orbital Split Curtain Website Intro ~2.24s)

- **Task ID**: 7.17
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/components/IntroCurtain.tsx` (new)
  - `web/src/app/layout.tsx`
  - `web/src/app/globals.css`
  - `tests/test_web_hygiene.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.17 เพิ่มแอนิเมชันเปิดเว็บไซต์แบบ Theatrical Orbital Split Curtain (~2.24 วินาที) ใน `IntroCurtain.tsx` ที่ mount ครั้งเดียวใน `layout.tsx` ใช้เฉพาะ GPU composite-only properties (`transform`, `opacity`), อัปเดตตัวเลข `00%` ถึง `100%` และเส้นแบ่งกลางผ่าน DOM refs โดยไม่มี React `setState` ต่อเฟรม, ยิง `dispatchWebGLPulse({ kind: "route-change", intensity: 1.0 })` ตอนเปิดม่าน, รองรับ `Skip`/`Escape`/`prefers-reduced-motion: reduce`, และ unmount สมบูรณ์ (`return null`) การตรวจอิสระทุก Gate ผ่านครบถ้วน (344/344 tests, lint, build, scope, 0 em dash)

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 6 ไฟล์ใน allowlist ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist 6 ไฟล์ (1 new, 3 edited, 2 bookkeeping) + `workflow/stages/01_spec/output/task-7.17-spec.md` เท่านั้น ไม่มีไฟล์นอก spec
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `ThreeCanvas.tsx`, `webgl-events.ts`, `page.tsx`, `src/`, `main.py`, DB schema, `.github/workflows/`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **GPU Composite-Only & 60fps Audit (`IntroCurtain.tsx`, `globals.css`)**:
  - อนิเมตเฉพาะ `transform` และ `opacity`: ไม่มี `backdrop-blur`, ไม่มี `transition-all`, ไม่มี `scale(0)` / `scale-0` (`intro-hud-enter` เริ่มที่ `scale(0.94)`), และไม่มี animation ของ `width`/`height`
  - `web/src/app/globals.css:7-8,145-190`: กำหนด studio easing tokens `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);` และ `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);` พร้อม `translate3d(0, -102%, 0)` / `translate3d(0, 102%, 0)`
  - `web/src/components/IntroCurtain.tsx:66-85`: อัปเดต `counterRef.current.textContent` และ `seamRef.current.style.transform` (`scaleX(...)`) ภายใน rAF loop เดียวที่จำกัดเวลา `1480ms` (0 `setState` ต่อเฟรม) และ unmount สมบูรณ์ (`if (phase === "done") return null;` ที่ `:97`) หลัง `760ms` (`560ms` เมื่อ Skip) พร้อม cleanup `cancelAnimationFrame`, `window.clearTimeout`, `window.removeEventListener("keydown", onKeyDown)`, และ `splitActionRef.current = null` (`:89-94`)
- **WebGL Synchronization**:
  - `web/src/components/IntroCurtain.tsx:45`: เรียก `dispatchWebGLPulse({ kind: "route-change", intensity: 1.0 })` ตอนเข้าสู่เฟส `"splitting"` ตรงตาม `WebGLPulseDetail` contract โดยไม่ต้องแก้ `webgl-events.ts` หรือ `ThreeCanvas.tsx`
- **Hydration, Accessibility, Interruptibility & Layering**:
  - SSR-safe: เริ่มด้วย `useState<IntroPhase>("loading")` ที่ `:14` โดยไม่อ่าน `window`/`matchMedia` ระหว่าง render (0 ความเสี่ยง React `#418`)
  - `prefers-reduced-motion: reduce`: ข้ามทันทีทั้งใน `useEffect` (`:21-25`) และใน CSS `@media (prefers-reduced-motion: reduce)` `.intro-curtain-root { display: none !important; }` (`globals.css:193-195`) ป้องกัน flash ก่อน hydration
  - Interruptibility: ปุ่ม `Skip` (`min-h-[44px]`, `aria-label="Skip intro animation"`) และคีย์ `Escape` เรียก `triggerSplit(true)` ที่ guard ด้วย `if (phaseRef.current !== "loading") return;` (`:31`) ป้องกัน timer leak จากการกดซ้ำ
  - Layering & Print: `pointer-events-none` ทันทีเมื่อ `isSplitting` (`:107`), `z-[80]` เหนือ `Navbar` (`z-50`) และ `MagneticCursor` (`z-[70]`), `print:hidden` + `@media print { [data-intro-curtain] { display: none !important; } }` (`globals.css:229`), และ mount ครั้งเดียวใน `web/src/app/layout.tsx:81`
- **Root Cause & Test Validity**:
  - เทสใหม่ทั้ง 5 ข้อใน `tests/test_web_hygiene.py:1961-2034` (`TestTask717OrbitalSplitCurtainIntroHygiene`) ครอบคลุมการ mount ใน `layout.tsx`, composite refs/zero blur/zero `scale(0)`, WebGL pulse & cleanup, reduced-motion/Escape/Skip/print, และ `globals.css` studio easing/split keyframes โดย fail บนโค้ดก่อน Task 7.17 ครบทั้ง 5 ข้อ

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `88/88` ข้อ (`OK`, 6.280s, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `344/344` ข้อ (`OK`, 33.307s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y, `/jobs` 1h/1y, `/analytics` 1h/1y, `/blueprints/[id]` SSG) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.17 รวม 7 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้เปิดตรวจสอบภาพแอนิเมชันจริง จังหวะ split + WebGL pulse การกด `Skip`/`Escape` และ DOM unmount ในเบราว์เซอร์จริงหลัง deploy บน Vercel (ไม่ได้รันคำสั่ง production หรือ `git commit`/`git push` ตามกติกา Stage 03)

## 5. Conclusion

`APPROVED` - งาน Task 7.17 ผ่านทุก Verification & Quality Gate และสอดคล้องกับ spec, 60fps composite-only animation performance, และ repo invariants ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

None
