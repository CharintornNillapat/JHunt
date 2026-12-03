# Review Report: Task 7.15.1 (Production P0 WebGL Shader Precision Hotfix, Deep Obsidian Black-Point & Studio Polish)

- **Task ID**: 7.15.1
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/components/ThreeCanvas.tsx`
  - `web/src/components/KineticMarquee.tsx`
  - `web/src/components/BlueprintCatalog.tsx`
  - `web/src/components/MagneticCursor.tsx`
  - `web/src/components/Navbar.tsx`
  - `web/src/app/page.tsx`
  - `web/src/app/analytics/page.tsx`
  - `web/src/components/BlueprintReader.tsx`
  - `tests/test_web_hygiene.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.15.1 แก้บั๊ก P0 WebGL `ShaderMaterial` uniform precision mismatch (`uPulse`) โดยลบ `precision mediump float;` ทั้ง 4 จุดใน `ThreeCanvas.tsx`, ปรับสีพื้นหลังและ selective bloom ให้เป็น linear-space deep obsidian (`#06080F`) แทนหมอกสีเทาซีด, และเก็บงาน P2 Studio Polish (`KineticMarquee`, Bento Featured card ใน `BlueprintCatalog`, `MagneticCursor`, `Navbar`, และ contrast ของข้อความรอง) การตรวจอิสระทุก Gate ผ่านสมบูรณ์ (334/334 tests, lint, build, scope, 0 em dash)

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 11 ไฟล์ใน allowlist ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist 11 ไฟล์ + `workflow/stages/01_spec/output/task-7.15.1-spec.md` เท่านั้น ไม่มีไฟล์นอก spec
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `web/src/lib/turso.ts`, `web/src/lib/globe-math.ts`, `src/`, `main.py`, DB schema, `.github/workflows/`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **P0 WebGL Shader Precision (`web/src/components/ThreeCanvas.tsx`)**:
  - ยืนยัน `MEDIUMP_COUNT = 0` และ `PRECISION_LINES = []` (ลบ `precision mediump float;` ทั้ง 4 จุดใน `BACKDROP_FRAGMENT_SHADER`, `DOTS_FRAGMENT_SHADER`, `ATMOSPHERE_FRAGMENT_SHADER`, และ `CHROMATIC_GRAIN_SHADER.fragmentShader`) ทำให้ Three.js inject precision ที่ตรงกันทั้ง vertex และ fragment shader สำหรับ `uPulse` และ uniform ทุกตัว
  - คง GLSL safety invariants ครบ: ทุก `smoothstep(edge0, edge1, x)` มี `edge0 < edge1` (`BAD_SMOOTHSTEPS = []`) และทุก `pow(base, exp)` clamp ด้วย `max(..., 0.0001)`
- **P1 Deep Obsidian Black-Point & Selective Bloom (`web/src/components/ThreeCanvas.tsx`)**:
  - `baseObsidian` เปลี่ยนเป็น linear-space `vec3(0.0022, 0.0032, 0.0075)` พร้อม linearize mood colors (`linA = uColorA * uColorA`, `linB = uColorB * uColorB`) เพื่อทำงานคู่กับ `OutputPass` linear-to-sRGB encoding โดยไม่ยก black point
  - `UnrealBloomPass` ปรับเป็น `strength: 0.36`, `radius: 0.48`, `threshold: 0.78` (`:571-576`) พร้อม dynamic `0.36 + currentPulse * 0.30 + currentConstellationAccent * 0.12` (`:893`), `uGrainAmount: 0.016` (`:206`), และ `FogExp2` density `0.009` (`:290`)
- **P2 Studio Polish, SSR & Accessibility**:
  - `web/src/components/KineticMarquee.tsx:66-76`: ปรับเป็น frosted glass `bg-[#06080f]/45 backdrop-blur-md border-white/10` พร้อม edge fade `from-[#06080f]/65`
  - `web/src/components/BlueprintCatalog.tsx:42-86,405-472`: เพิ่ม pure SSR-safe `extractProblemExcerpt()` (รองรับ empty/missing markdown, frontmatter, และ code fences อย่างปลอดภัย), แสดง excerpt + highlight strip 3 ช่อง (`Track`/`Domain`/`Level`) + สูงสุด 7 tech pills + ลิงก์ `/jobs?skills=...` แบบ sibling `<Link>` ข้าง `View Blueprint` `<Link>` ใน footer (ยืนยันไม่มี nested `<a>` ภายใน `<Link>`)
  - `web/src/components/MagneticCursor.tsx:87-88,136`: เพิ่ม ring lerp เป็น `0.34` และลบ `transform` ออกจาก CSS `transition-[width,height,background-color,border-color]` ไม่ให้ชนกับ rAF transform
  - `web/src/components/Navbar.tsx:48,114`: เพิ่ม `aria-label="GitHub"` และขยาย top clearance veil เป็น `h-24` พร้อม `backdrop-blur-[2px]`
  - Contrast bumps: `web/src/app/page.tsx:139` (`text-zinc-200/90`), `web/src/app/analytics/page.tsx:69` (`text-zinc-200/90`), และ `web/src/components/BlueprintReader.tsx:606` (`text-zinc-200 font-mono`)
- **Root Cause & Test Validity**:
  - เทสใหม่ทั้ง 4 ข้อใน `tests/test_web_hygiene.py:1839-1884` (`TestTask7151HotfixAndPolishHygiene`) ผูกตรงกับการแก้ P0 precision, P1 linear obsidian + selective bloom threshold `>= 0.75`, P2 cursor lerp `>= 0.30` + no transform transition conflict, และ `Navbar`/`KineticMarquee`/`BlueprintCatalog`/contrast และ fail บนโค้ดก่อน Task 7.15.1 ครบทั้ง 4 ข้อ

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `78/78` ข้อ (`OK`, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `334/334` ข้อ (`OK`, 29.407s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y, `/jobs` 1h/1y, `/analytics` 1h/1y, `/blueprints/[id]` SSG) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.15.1 รวม 12 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้เปิดตรวจสอบ browser console และสี `#06080F` จริงหลัง deploy บน Vercel และไม่ได้รันคำสั่ง production หรือ `git commit`/`git push` ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.15.1 ผ่านทุก Verification & Quality Gate และแก้ปัญหา P0/P1/P2 ตรง root cause ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

- Never declare `precision mediump float;` inside Three.js `ShaderMaterial` shaders (let Three.js prepend matching precision to both vertex and fragment shaders to prevent uniform precision link errors like `INVALID_OPERATION: useProgram`).
