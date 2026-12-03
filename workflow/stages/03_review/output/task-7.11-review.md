# Review Report: Task 7.11 (Jobs Board with Original Posting Links + Skill Gap Job Matches)

- **Task ID**: 7.11
- **Date**: 2026-12-03
- **Reviewer**: JHunt Reviewer (Stage 03)
- **Target files**:
  - `web/src/lib/market-helpers.ts`
  - `web/src/lib/skill-gap-types.ts`
  - `web/src/lib/turso.ts`
  - `web/src/app/jobs/page.tsx`
  - `web/src/components/JobsExplorer.tsx`
  - `web/src/components/JobsSkeleton.tsx`
  - `web/src/components/Navbar.tsx`
  - `web/src/components/SkillGapMatcher.tsx`
  - `web/src/app/sitemap.ts`
  - `web/src/app/api/revalidate/route.ts`
  - `tests/test_web_hygiene.py`
  - `docs/contexts/task-ledger.md` (bookkeeping)
  - `workflow/stages/02_build/output/build-report.md` (bookkeeping)
- **Status**: `APPROVED`

## 1. Executive Summary

Task 7.11 เพิ่มหน้าบอร์ดประกาศงานจูเนียร์ `/jobs` พร้อมลิงก์ไปยังประกาศต้นฉบับและฟิลเตอร์ค้นหา/กรองทักษะ และเชื่อมผลลัพธ์งานที่ตรงกับสแตกใน `Check Your Stack` บนหน้า `/analytics` (`Top Matching Jobs` + ลิงก์ `Browse all matching jobs` ไปยัง `/jobs?skills=...`) การตรวจสอบอิสระทุก Gate ผ่านสมบูรณ์ ทั้งโครงสร้าง SQL ที่ตรงกับ `src/storage/schema.py`, การป้องกัน XSS ของ external URLs แบบ defense-in-depth, ความครอบคลุมของเทสใหม่ 10 ข้อ, ขอบเขตไฟล์ที่ตรงตาม spec 100%, กฎ 0 em dash, `npm run lint`, และ `npm run build`

## 2. Deliverables & Invariants Verification

- **Step 0 (Ignored-Target Check)**: รัน `git check-ignore -v` กับไฟล์เป้าหมายทั้ง 13 ไฟล์ใน allowlist ของ spec ทุกไฟล์คืน exit code `1` (ไม่มีไฟล์ถูก git-ignore)
- **Scope & Untracked Files**:
  - `git status --porcelain --untracked-files=all` ตรงตาม allowlist 13 ไฟล์ + `workflow/stages/01_spec/output/task-7.11-spec.md` ไม่มีไฟล์นอก spec และไม่มี untracked artifact แปลกปลอม
  - ไม่มีการแก้ไข `web/package.json`, `web/package-lock.json`, `requirements*`, `src/`, `main.py`, `.github/workflows/`, schema ฐานข้อมูล หรือ `AGENTS.md`
  - ตรวจสอบ `web/.env*` พบเฉพาะ `.env.example` (ไม่มี secret หรือ local env file หลงเหลือ)
- **Deliverables vs Spec**:
  - `web/src/lib/market-helpers.ts:1116-1378`: เพิ่ม `sanitizeExternalUrl`, `normalizeJobSource`, `parseSkillsQueryParam`, `filterJobPostings`, `rankMatchingJobs` พร้อม type `JobSourceLabel`, `JobPostingItem`, `MatchedJobItem`, `JobFilterOptions` ครบถ้วน
  - `web/src/lib/turso.ts`: เพิ่ม `getJuniorJobPostings(limit = 500)` ใช้ parameterized SQL (`LIMIT ?` กับ `args: [safeLimit]`), เลือกเฉพาะคอลัมน์จริงตาม `src/storage/schema.py` (ไม่พบ `s.skill`), คงเงื่อนไข `NOT IN ('non-tech', 'senior', 'lead')`, กรอง `isSeniorTitle` และ `isExcludedExperienceLevel` และ sanitize URL ด้วย `sanitizeExternalUrl`; อัปเดต `calculateSkillGap` ให้คำนวณ `matchedJobs` ผ่าน `rankMatchingJobs(jobPostings, userSkills, 6)` เมื่อ `userLowerSet.size > 0`
  - `web/src/app/jobs/page.tsx`, `web/src/components/JobsExplorer.tsx`, `web/src/components/JobsSkeleton.tsx`: ตั้ง `export const revalidate = 3600`, ครอบ `<JobsExplorer jobs={jobs} />` ด้วย `<Suspense fallback={<JobsSkeleton />}>`, รองรับ query param `?skills=...`, ฟิลเตอร์ค้นหา/role/source/salary-only/skill chips, pagination (`Show more jobs`), accessibility (`aria-pressed`, `focus-visible`, `min-h-[44px]`), และ defense-in-depth `sanitizeExternalUrl(job.url)` พร้อม `target="_blank" rel="noopener noreferrer"` และ fallback `"Link unavailable"`
  - `web/src/components/SkillGapMatcher.tsx` & `web/src/lib/skill-gap-types.ts`: เพิ่มฟิลด์ `matchedJobs: MatchedJob[]`, แสดงส่วน `Top Matching Jobs` พร้อมลิงก์งานต้นฉบับแบบปลอดภัยและ `<Link href="/jobs?skills=...">Browse all matching jobs</Link>`
  - `web/src/components/Navbar.tsx`, `web/src/app/sitemap.ts`, `web/src/app/api/revalidate/route.ts`: เพิ่มเส้นทาง `/jobs` ในแถบนำทาง, sitemap, และ on-demand revalidation (`revalidatePath("/jobs")` และ response `paths: ["/", "/jobs", "/analytics"]`)
- **Root Cause & Test Validity**:
  - เทสใหม่ทั้ง 10 ข้อใน `tests/test_web_hygiene.py:833-1204` จะ fail บนโค้ดก่อน Task 7.11 และทดสอบพฤติกรรมหลักโดยตรง:
    - `TestJobsFeatureHygiene` (5 ข้อ): ตรวจไฟล์/ISR/Suspense ของ `web/src/app/jobs/page.tsx` และ `JobsSkeleton.tsx`, ตรวจการเพิ่ม `/jobs` ใน `Navbar.tsx` / `sitemap.ts` / `api/revalidate/route.ts`, ตรวจ safe external link attrs ใน `JobsExplorer.tsx`, ตรวจ `matchedJobs` และ `/jobs?skills=` ใน `SkillGapMatcher.tsx` / `skill-gap-types.ts` / `turso.ts`, และรัน SQL จริงจาก `getJuniorJobPostings` กับ `getSkillGapBaseData` เทียบกับ in-memory SQLite ที่สร้างจาก `src/storage/schema.py` (`SCHEMA_STATEMENTS`)
    - `TestJobsHelpersBehavior` (5 ข้อ): รัน Node จริงทดสอบ `sanitizeExternalUrl`, `normalizeJobSource`, `parseSkillsQueryParam`, `filterJobPostings`, และ `rankMatchingJobs` ที่ `web/src/lib/market-helpers.ts:1116-1378`
- **Security & Free-Tier Invariants**:
  - Parameterized SQL เท่านั้น, ไม่มี `javascript:`/`data:` URL ที่ผ่านการ render เป็น `<a href>`, ไม่มี secret หรือ Turso DB URL รั่วไหลลง log, ไม่เพิ่ม dependency หรือ paid service ใหม่

## 3. Verification & Quality Gates

- **Python Hermetic Test Suite** (ล้างค่า `TURSO_*`, `GEMINI_*`, `TELEGRAM_*`, `ANTHROPIC_*` ก่อนรัน):
  - `uv run python -m unittest tests.test_web_hygiene -v`: ผ่าน `49/49` ข้อ (6.055s, 0 skipped, รัน Node behavior tests ครบทุกข้อ)
  - `uv run python -m unittest discover tests`: ผ่าน `303/303` ข้อ (`OK`, 28.818s)
- **Next.js Web Build & Lint** (ล้างค่า `TURSO_*`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `REVALIDATE_TOKEN` ก่อนรัน):
  - `cd web; npm run lint`: exit code `0` (0 errors, 0 warnings)
  - `cd web; npm run build`: exit code `0`, Next.js 16.4.6 (Turbopack), prerender ครบ `10/10` routes, ยืนยัน route `/jobs` เป็น Static/ISR (`1h` / `1y`) และไม่พบ Turso DB URL leak ใน build log
- **Copywriting & antislop compliance**:
  - สแกนอักขระ em dash (`U+2014`) ในทุกไฟล์ที่เกี่ยวข้องกับ Task 7.11 รวม 14 ไฟล์ (รวม spec และ build report): พบ `0` ตัว

## 4. What Was NOT Verified

- ไม่ได้รัน live production network query กับ Turso cloud จริง หรือ deploy ขึ้น Vercel เพื่อตรวจ UI ด้วยเบราว์เซอร์จริง (ตรวจด้วย hermetic SQLite schema parity, Node behavior tests, ESLint, และ Next.js production build แทน)
- ไม่ได้รัน pipeline สคริปต์ production (`main.py`, `notifier.py`) หรือคำสั่ง git write ตามกติกา Stage 03

## 5. Conclusion

`APPROVED` - งาน Task 7.11 ผ่านทุก Verification & Quality Gate และสอดคล้องกับ task spec และ repo invariants ครบถ้วน ไม่มีรายการ blocking หรือ non-blocking ที่ต้องแก้ไขเพิ่มเติม

## 6. Rule Candidates

None
