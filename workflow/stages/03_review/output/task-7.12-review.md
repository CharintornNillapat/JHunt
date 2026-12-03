# Review Report: Task 7.12 (Home & Blueprint Reader UX Polish, React #418 Fix, DevOps Category Fix & CI Hygiene)

- **Task ID**: 7.12
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/lib/format.ts`
  - `web/src/components/Navbar.tsx`
  - `web/src/app/page.tsx`
  - `web/src/components/BlueprintCatalog.tsx`
  - `web/src/app/blueprints/[id]/page.tsx`
  - `web/src/components/BlueprintReader.tsx`
  - `src/generator/markdown_exporter.py`
  - `.github/workflows/scraper_cron.yml`
  - `tests/test_web_hygiene.py`
  - `tests/test_generator.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.12 ปรับปรุง UX และภาษาบนหน้า `/` และ `/blueprints/[id]` ให้ชัดเจนสำหรับผู้หางานจูเนียร์ แก้บั๊ก React `#418` hydration mismatch และจำนวนหมวด `Cloud & DevOps` ที่ตกหล่นในแท็บตัวกรอง เพิ่ม fallback path ที่ปลอดภัยบน POSIX ใน `src/generator/markdown_exporter.py` และอัปเกรด GitHub Actions ใน `.github/workflows/scraper_cron.yml` เป็น Node 24-native (`@v6`/`@v5`/`@v7`) การตรวจอิสระทุก Gate ผ่านสมบูรณ์โดยไม่กระทบงาน Task 7.11 ที่อยู่ใน working tree เดียวกัน

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 12 ไฟล์ใน allowlist ของ Task 7.12 ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Working-Tree Separation & Scope Check**:
  - `git status --porcelain --untracked-files=all` มี 24 รายการ ซึ่งเป็นสหภาพของไฟล์ Task 7.11 (`APPROVED` ใน `workflow/stages/03_review/output/task-7.11-review.md`) กับ allowlist ของ Task 7.12 (+ `workflow/stages/01_spec/output/task-7.12-spec.md`) เท่านั้น ไม่มีไฟล์นอก spec
  - งาน Task 7.11 คงอยู่ครบถ้วน: ลิงก์ `/jobs` ใน `web/src/components/Navbar.tsx:27` และเทส Task 7.11 ทั้ง 10 ข้อใน `tests/test_web_hygiene.py` ผ่านทั้งหมด
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `requirements.txt`, `requirements.lock`, `src/storage/schema.py`, หรือ `AGENTS.md` และพบเฉพาะ `.env.example` ใน `web/`
- **Deliverables vs Spec & Root-Cause Verification**:
  - **React `#418` Hydration Fix**:
    - `web/src/lib/format.ts:17-35`: `formatDate()` แปลง timestamp รูปแบบ SQLite (`YYYY-MM-DD HH:MM:SS`) เป็น ISO UTC (`Z`) และกำหนด `timeZone: "UTC"` ใน `toLocaleDateString("en-US", ...)` ทำให้ผลลัพธ์บน SSR และ client ตรงกันทุก timezone
    - `web/src/components/BlueprintReader.tsx:319-321`: override `pre({ children })` ให้คืน `<>{children}</>` ป้องกัน `<pre><div><pre>` ซ้อนกันจาก `react-markdown` ที่ก่อให้เกิด React `#418`
  - **DevOps Category Count Fix**:
    - `web/src/lib/format.ts:37-82`: `classifyBlueprintCategory()` จำแนกหมวดแบบ mutually exclusive และ exhaustive (`CLOUD_DEVOPS`, `DATA_AI`, `FULLSTACK`, `BACKEND`)
    - `web/src/components/BlueprintCatalog.tsx:33-59,101-103`: เพิ่มแท็บ `Cloud & DevOps` และนับ/กรองทุกโปรเจกต์ผ่าน `classifyBlueprintCategory(p.role)` ทำให้ผลรวมทุกหมวดเท่ากับ `All` เสมอ
  - **UX & Plain-English Copywriting**:
    - ตรวจไม่พบ debug/internal jargon (`OBSIDIAN HUB // V2`, `TECH INGESTION ENGINE`, `GENERATION SOURCE`, `SPEC IDENTIFIER`, `Gemini Synthesis`, `Curated Archetype`, `P95 Staff`, `JHUNT ARCHITECTURE ENGINE`) ใน `Navbar.tsx`, `page.tsx`, `BlueprintCatalog.tsx`, `BlueprintReader.tsx`, และ `blueprints/[id]/page.tsx`
    - `web/src/lib/format.ts:84-113` + `web/src/components/BlueprintReader.tsx:247`: `stripBlueprintLeadMetadata()` ตัด frontmatter, H1, และ lead metadata blockquote ที่ซ้ำออกโดยไม่ลบเนื้อหาส่วนอื่น
    - `web/src/components/BlueprintReader.tsx:27,386,557-558,677,687`: เพิ่ม `SECTION_EXPLAINERS` 1 บรรทัดใต้หัวข้อหลัก, ปรับปุ่มคัดลอกบนมือถือ/เดสก์ท็อปเป็น `Copy` / `Copy Markdown`, และเพิ่มลิงก์ `/jobs?skills=...` และ `/analytics`
    - `web/src/app/blueprints/[id]/page.tsx:28`: ใช้ `parseTechStack(project.tech_stack)` สำหรับ meta description
  - **POSIX Export Path & Env Invariant**:
    - `src/generator/markdown_exporter.py:24-32,178-187`: เพิ่ม `POSIX_DEFAULT_EXPORT_DIR = Path("data/exported_blueprints")` และ `get_default_export_dir()` คง `DEFAULT_EXPORT_DIR` บน Windows (`os.name == "nt"`), ใช้ `Path("data/exported_blueprints")` บน non-Windows, และรองรับลำดับ `export_dir` -> `EXPORT_DIR` -> `OBSIDIAN_VAULT_PATH` -> `get_default_export_dir()` โดยนับ empty env var เป็น unset ด้วย `(os.getenv(...) or "").strip()`
  - **CI Hygiene**:
    - `.github/workflows/scraper_cron.yml:25,32,47,86`: อัปเกรดเป็น `actions/checkout@v6`, `actions/cache/restore@v5`, `astral-sh/setup-uv@v7`, `actions/cache/save@v5` โดยคง `--sources jobthai`, `PYTHONUNBUFFERED: "1"`, `JHUNT_REQUIRE_TURSO: "1"`, และ default `LLM_PROVIDER=gemini` ไม่แตะ secrets หรือ Anthropic
- **Root Cause & Test Validity**:
  - เทสใหม่ทั้ง 9 ข้อจะ fail บนโค้ดก่อน Task 7.12 และผูกตรงกับบรรทัดที่แก้:
    - `tests/test_web_hygiene.py:1210-1259` (`TestHomeAndBlueprintUxHygiene` 4 ข้อ): ตรวจ jargon/jobs link ใน `Navbar.tsx` + `page.tsx` + `BlueprintCatalog.tsx`, ตรวจ `pre()` override + metadata dedupe ใน `BlueprintReader.tsx`, ตรวจ `SECTION_EXPLAINERS` + ลิงก์ `/jobs?skills=` + `/analytics`, และตรวจ action versions + `--sources jobthai` ใน `.github/workflows/scraper_cron.yml`
    - `tests/test_web_hygiene.py:1260-1360` (`TestFormatHelpersBehavior` 3 ข้อ): รัน Node จริงทดสอบ `formatDate()`, `classifyBlueprintCategory()`, และ `stripBlueprintLeadMetadata()` ใน `web/src/lib/format.ts:17-113`
    - `tests/test_generator.py:270-291` (2 ข้อ): ทดสอบ `get_default_export_dir("posix" / "nt")` และลำดับ fallback `EXPORT_DIR` / `OBSIDIAN_VAULT_PATH` / POSIX default ใน `src/generator/markdown_exporter.py:27-32,178-187`

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_API_KEY`, `LLM_PROVIDER`, `SCRAPER_SOURCES`, `EXPORT_DIR`, `OBSIDIAN_VAULT_PATH`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene tests.test_generator -v`: ผ่าน `82/82` ข้อ (`OK`, 6.638s, 0 skips)
  - `uv run python -m unittest discover tests`: ผ่าน `312/312` ข้อ (`OK`, 29.455s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes (`/` 1h/1y, `/jobs` 1h/1y, `/analytics` 1h/1y, `/blueprints/[id]` SSG) และไม่พบ Turso DB URL leak ใน log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.12 รวม 13 ไฟล์: พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้เปิดตรวจสอบการ render จริงในเบราว์เซอร์บน Vercel และไม่ได้รัน GitHub Actions workflow `.github/workflows/scraper_cron.yml` จริงบน Ubuntu runner (หมายเหตุ: การ push ไฟล์ `.github/workflows/scraper_cron.yml` ต้องได้รับการอนุมัติจากผู้ใช้ก่อนตาม `AGENTS.md`)
- ไม่ได้รัน pipeline production (`main.py`, `notifier.py`), Turso writes, หรือคำสั่ง `git commit`/`git push` ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.12 ผ่านทุก Verification & Quality Gate ครบถ้วน สอดคล้องกับ spec และ repo invariants และไม่กระทบงาน Task 7.11 ใน working tree ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

None
