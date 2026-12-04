import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.storage.schema import SCHEMA_STATEMENTS
WEB_SRC = ROOT / "web" / "src"
SITE_URL_FILE = WEB_SRC / "lib" / "site-url.ts"
TURSO_TS_FILE = WEB_SRC / "lib" / "turso.ts"


class TestWebSourceHygiene(unittest.TestCase):
    def test_web_source_has_no_foreign_domain_fallback(self):
        offenders = []
        for path in sorted(WEB_SRC.rglob("*")):
            if path.suffix in (".ts", ".tsx"):
                content = path.read_text(encoding="utf-8")
                if "jhunt.vercel.app" in content:
                    offenders.append(str(path.relative_to(ROOT)))
        self.assertEqual(offenders, [], f"Foreign domain fallback found in: {offenders}")

    def test_metadata_routes_use_shared_site_url_helper(self):
        targets = [
            WEB_SRC / "app" / "layout.tsx",
            WEB_SRC / "app" / "robots.ts",
            WEB_SRC / "app" / "sitemap.ts",
        ]
        for path in targets:
            content = path.read_text(encoding="utf-8")
            rel = str(path.relative_to(ROOT))
            self.assertIn("getSiteUrl", content, f"Missing getSiteUrl helper in {rel}")
            self.assertNotIn(
                "process.env.NEXT_PUBLIC_APP_URL",
                content,
                f"Direct NEXT_PUBLIC_APP_URL read remains in {rel}",
            )

    def test_turso_client_log_omits_database_url(self):
        content = TURSO_TS_FILE.read_text(encoding="utf-8")
        pattern = re.compile(r"console\.\w+\([^;]*\$\{(?:url|rawUrl)\b", re.DOTALL)
        match = pattern.search(content)
        self.assertIsNone(
            match,
            f"Database URL interpolation found in console log: {match.group(0) if match else ''}",
        )


def _node_major_version() -> int | None:
    node = shutil.which("node")
    if not node:
        return None
    proc = subprocess.run(
        [node, "-v"],
        capture_output=True,
        text=True,
        timeout=10,
        encoding="utf-8",
    )
    if proc.returncode != 0:
        return None
    match = re.match(r"v?(\d+)", proc.stdout.strip())
    return int(match.group(1)) if match else None


class TestSiteUrlBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_get_site_url(self, env: dict[str, str]) -> tuple[object, str]:
        self.assertTrue(
            SITE_URL_FILE.is_file(),
            f"Missing helper module: {SITE_URL_FILE.relative_to(ROOT)}",
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "site-url.mts"
            mts_file.write_text(
                SITE_URL_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                (
                    "import { getSiteUrl } from "
                    + json.dumps(mts_file.as_uri())
                    + ";\n"
                    + "const env = JSON.parse(process.argv[2]);\n"
                    + "console.log(JSON.stringify(getSiteUrl(env)));\n"
                ),
                encoding="utf-8",
            )
            proc = subprocess.run(
                ["node", str(runner), json.dumps(env)],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
            )
            self.assertEqual(
                proc.returncode,
                0,
                f"Node exited with {proc.returncode}: {proc.stderr}",
            )
            lines = [line for line in proc.stdout.splitlines() if line.strip()]
            self.assertTrue(lines, f"No stdout from node; stderr={proc.stderr!r}")
            return json.loads(lines[-1]), proc.stderr

    def test_explicit_app_url_is_normalized(self):
        result, _ = self._run_get_site_url(
            {"NEXT_PUBLIC_APP_URL": " https://example.test/ "}
        )
        self.assertEqual(result, "https://example.test")

    def test_explicit_app_url_wins_over_vercel(self):
        result, _ = self._run_get_site_url(
            {
                "NEXT_PUBLIC_APP_URL": "https://custom.example.test",
                "VERCEL_PROJECT_PRODUCTION_URL": "vercel.example.test",
            }
        )
        self.assertEqual(result, "https://custom.example.test")

    def test_blank_app_url_uses_vercel_production_host(self):
        for blank in ("", "   "):
            with self.subTest(blank=blank):
                result, _ = self._run_get_site_url(
                    {
                        "NEXT_PUBLIC_APP_URL": blank,
                        "VERCEL_PROJECT_PRODUCTION_URL": "my-app.example.test",
                    }
                )
                self.assertEqual(result, "https://my-app.example.test")

    def test_unset_returns_null(self):
        for env in ({}, {"NEXT_PUBLIC_APP_URL": "   ", "VERCEL_PROJECT_PRODUCTION_URL": ""}):
            with self.subTest(env=env):
                result, _ = self._run_get_site_url(env)
                self.assertIsNone(result)

    def test_invalid_app_url_returns_null_without_echoing_value(self):
        for bad_value in ("not-a-url-sentinel", "ftp://sentinel.test"):
            with self.subTest(bad_value=bad_value):
                result, stderr = self._run_get_site_url(
                    {
                        "NEXT_PUBLIC_APP_URL": bad_value,
                        "VERCEL_PROJECT_PRODUCTION_URL": "my-app.example.test",
                    }
                )
                self.assertIsNone(result)
                self.assertNotIn("sentinel", stderr)
                self.assertIn("NEXT_PUBLIC_APP_URL", stderr)


REVALIDATE_AUTH_FILE = WEB_SRC / "lib" / "revalidate-auth.ts"
REVALIDATE_ROUTE_FILE = WEB_SRC / "app" / "api" / "revalidate" / "route.ts"
WEB_PACKAGE_JSON = ROOT / "web" / "package.json"


class TestRevalidateAndPackageHygiene(unittest.TestCase):
    def test_revalidate_route_uses_constant_time_auth_helper(self):
        content = REVALIDATE_ROUTE_FILE.read_text(encoding="utf-8")
        self.assertIn("getRevalidateSecret", content)
        self.assertIn("isValidRevalidateToken", content)
        self.assertNotIn("process.env.REVALIDATE_TOKEN", content)
        self.assertNotIn("!== secret", content)

    def test_revalidate_route_does_not_leak_raw_error_message(self):
        content = REVALIDATE_ROUTE_FILE.read_text(encoding="utf-8")
        self.assertNotIn("err.message", content)
        self.assertNotIn("String(err)", content)
        self.assertNotIn("error: errorMsg", content)

    def test_web_next_version_is_upgraded_past_16_4_0(self):
        pkg = json.loads(WEB_PACKAGE_JSON.read_text(encoding="utf-8"))
        self.assertEqual(pkg.get("dependencies", {}).get("next"), "16.4.6")
        self.assertEqual(pkg.get("devDependencies", {}).get("eslint-config-next"), "16.4.6")

    def test_root_unused_package_files_removed(self):
        self.assertFalse((ROOT / "package.json").exists())
        self.assertFalse((ROOT / "package-lock.json").exists())


class TestRevalidateAuthBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_auth(self, action: str, payload: dict) -> object:
        self.assertTrue(
            REVALIDATE_AUTH_FILE.is_file(),
            f"Missing helper module: {REVALIDATE_AUTH_FILE.relative_to(ROOT)}",
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "revalidate-auth.mts"
            mts_file.write_text(
                REVALIDATE_AUTH_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                (
                    "import { getRevalidateSecret, isValidRevalidateToken } from "
                    + json.dumps(mts_file.as_uri())
                    + ";\n"
                    + "const input = JSON.parse(process.argv[2]);\n"
                    + "if (input.action === 'secret') {\n"
                    + "  console.log(JSON.stringify(getRevalidateSecret(input.env)));\n"
                    + "} else {\n"
                    + "  console.log(JSON.stringify(isValidRevalidateToken(input.provided, input.expected)));\n"
                    + "}\n"
                ),
                encoding="utf-8",
            )
            proc = subprocess.run(
                ["node", str(runner), json.dumps({"action": action, **payload})],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
            )
            self.assertEqual(
                proc.returncode,
                0,
                f"Node exited with {proc.returncode}: {proc.stderr}",
            )
            lines = [line for line in proc.stdout.splitlines() if line.strip()]
            self.assertTrue(lines, f"No stdout from node; stderr={proc.stderr!r}")
            return json.loads(lines[-1])

    def test_get_revalidate_secret_trims_valid_value(self):
        result = self._run_auth("secret", {"env": {"REVALIDATE_TOKEN": "  my-secret-token  "}})
        self.assertEqual(result, "my-secret-token")

    def test_get_revalidate_secret_treats_blank_as_null(self):
        for env in ({}, {"REVALIDATE_TOKEN": ""}, {"REVALIDATE_TOKEN": "   \t\n  "}):
            with self.subTest(env=env):
                self.assertIsNone(self._run_auth("secret", {"env": env}))

    def test_valid_token_matches_exact_secret(self):
        self.assertIs(
            self._run_auth("verify", {"provided": "my-secret-token", "expected": "my-secret-token"}),
            True,
        )

    def test_invalid_token_same_and_different_lengths_return_false(self):
        cases = [
            ("wrong-secret-tk", "my-secret-token"),
            ("short", "my-secret-token"),
            ("much-longer-token-value", "my-secret-token"),
            ("รหัสลับไทย", "my-secret-token"),
        ]
        for provided, expected in cases:
            with self.subTest(provided=provided):
                self.assertIs(
                    self._run_auth("verify", {"provided": provided, "expected": expected}),
                    False,
                )

    def test_null_or_empty_token_or_secret_returns_false(self):
        for provided, expected in ((None, "secret"), ("", "secret"), ("secret", "")):
            with self.subTest(provided=provided, expected=expected):
                self.assertIs(
                    self._run_auth("verify", {"provided": provided, "expected": expected}),
                    False,
                )


MARKET_HELPERS_FILE = WEB_SRC / "lib" / "market-helpers.ts"


class TestWebMarketHygiene(unittest.TestCase):
    def test_turso_ts_uses_market_helpers_and_analyzed_job_denominator(self):
        content = TURSO_TS_FILE.read_text(encoding="utf-8")
        self.assertIn("./market-helpers", content)
        for symbol in (
            "mergeSkillStatsRows",
            "dedupeProjects",
            "cleanBlueprintTechStack",
            "isSeniorTitle",
        ):
            self.assertIn(symbol, content, f"Missing {symbol} usage in turso.ts")
        self.assertNotIn("SELECT COUNT(*) AS total FROM jobs", content)
        self.assertNotIn("SELECT COUNT(DISTINCT title) AS total FROM generated_projects", content)

    def test_turso_ts_excludes_senior_and_lead_in_sql(self):
        content = TURSO_TS_FILE.read_text(encoding="utf-8")
        matches = re.findall(
            r"NOT\s+IN\s*\(\s*'non-tech'\s*,\s*'senior'\s*,\s*'lead'\s*\)",
            content,
            flags=re.IGNORECASE,
        )
        self.assertGreaterEqual(
            len(matches),
            3,
            "Expected ('non-tech', 'senior', 'lead') exclusion filters on skills_extracted queries",
        )

    def test_turso_ts_fallback_titles_match_six_python_archetypes(self):
        from src.generator.ideation_engine import FALLBACK_TITLES

        content = TURSO_TS_FILE.read_text(encoding="utf-8")
        self.assertEqual(len(FALLBACK_TITLES), 6)
        for title in FALLBACK_TITLES:
            self.assertIn(title, content, f"Missing fallback title in turso.ts: {title}")


class TestMarketHelpersBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_market_helper(self, script_body: str) -> object:
        self.assertTrue(
            MARKET_HELPERS_FILE.is_file(),
            f"Missing helper module: {MARKET_HELPERS_FILE.relative_to(ROOT)}",
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "market-helpers.mts"
            mts_file.write_text(
                MARKET_HELPERS_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                f'import * as mh from {json.dumps(mts_file.as_uri())};\n{script_body}\n',
                encoding="utf-8",
            )
            proc = subprocess.run(
                ["node", str(runner)],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
            )
            self.assertEqual(
                proc.returncode,
                0,
                f"Node exited with {proc.returncode}: {proc.stderr}",
            )
            lines = [line for line in proc.stdout.splitlines() if line.strip()]
            self.assertTrue(lines, f"No stdout from node; stderr={proc.stderr!r}")
            return json.loads(lines[-1])

    def test_compute_skill_percentage_prevents_zero_for_nonzero_mentions(self):
        result = self._run_market_helper(
            "console.log(JSON.stringify(["
            "mh.computeSkillPercentage(28, 250),"
            "mh.computeSkillPercentage(1, 250),"
            "mh.computeSkillPercentage(0, 250),"
            "mh.computeSkillPercentage(300, 250)"
            "]));"
        )
        self.assertEqual(result, [11, 0.4, 0, 100])

    def test_canonicalize_skill_merges_sql_server_dotnet_and_strips_versions(self):
        inputs = [
            "Microsoft SQL Server",
            "MS SQL Server",
            "MSSQL",
            ".NET Core",
            "ASP.NET",
            "Python 3.12",
            "PostgreSQL 16",
            "RESTful API",
        ]
        result = self._run_market_helper(
            f"const inputs = {json.dumps(inputs)};\n"
            "console.log(JSON.stringify(inputs.map((x) => mh.canonicalizeSkill(x).canonical)));"
        )
        self.assertEqual(
            result,
            [
                "SQL Server",
                "SQL Server",
                "SQL Server",
                ".NET",
                ".NET",
                "Python",
                "PostgreSQL",
                "REST API",
            ],
        )

    def test_merge_skill_stats_rows_computes_weighted_salary_and_excludes_non_engineering(self):
        rows = [
            {"skill": "Microsoft SQL Server", "category": "database", "job_count": 10, "salary_count": 4, "avg_salary_thb": 50000},
            {"skill": "SQL Server", "category": "database", "job_count": 15, "salary_count": 6, "avg_salary_thb": 60000},
            {"skill": "Docker", "category": "cloud", "job_count": 28, "salary_count": 9, "avg_salary_thb": 55000},
            {"skill": "Project Management", "category": "other", "job_count": 20, "salary_count": 8, "avg_salary_thb": 95000},
        ]
        result = self._run_market_helper(
            f"const rows = {json.dumps(rows)};\n"
            "console.log(JSON.stringify(mh.mergeSkillStatsRows(rows, 100)));"
        )
        self.assertEqual(result["databases"], [{"name": "SQL Server", "count": 25, "percentage": 25}])
        self.assertEqual(result["clouds"], [{"name": "Docker", "count": 28, "percentage": 28}])
        comp_by_skill = {item["skill"]: item for item in result["topCompensatedSkills"]}
        self.assertIn("SQL Server", comp_by_skill)
        self.assertEqual(comp_by_skill["SQL Server"]["sample_count"], 10)
        self.assertEqual(comp_by_skill["SQL Server"]["avg_salary"], 56000)
        self.assertNotIn("Project Management", comp_by_skill)

    def test_clean_blueprint_tech_stack_strips_versions_git_and_deduplicates(self):
        raw_stack = '["Python 3.12", "PostgreSQL 16", "Git", "MS SQL Server", "Microsoft SQL Server", "Docker"]'
        result = self._run_market_helper(
            f"console.log(JSON.stringify(mh.cleanBlueprintTechStack({json.dumps(raw_stack)})));"
        )
        self.assertEqual(result, ["Python", "PostgreSQL", "SQL Server", "Docker"])

    def test_dedupe_projects_collapses_plural_and_reordered_variants_keeping_latest(self):
        projects = [
            {"id": 1, "title": "Idempotent PromptPay Webhook Ledgers", "created_at": "2026-10-10T00:00:00Z"},
            {"id": 3, "title": "Idempotent PromptPay Webhook Ledger", "created_at": "2026-10-12T00:00:00Z"},
            {"id": 2, "title": "PromptPay Webhook Payment Processor", "created_at": "2026-10-11T00:00:00Z"},
            {"id": 4, "title": "Thai Clinic Appointment Queue", "created_at": "2026-10-09T00:00:00Z"},
        ]
        result = self._run_market_helper(
            f"const projects = {json.dumps(projects)};\n"
            "console.log(JSON.stringify(mh.dedupeProjects(projects).map((p) => p.title)));"
        )
        self.assertEqual(
            result,
            ["Idempotent PromptPay Webhook Ledger", "Thai Clinic Appointment Queue"],
        )

    def test_is_senior_title_excludes_english_and_thai_senior_terms_safely(self):
        titles = [
            "Senior Backend Engineer",
            "Sr. Python Dev",
            "Tech Lead",
            "VP of Engineering",
            "หัวหน้าทีมพัฒนา",
            "ผู้จัดการฝ่ายไอที",
            "โปรแกรมเมอร์อาวุโส",
            "SRE Engineer",
            "Headless CMS Developer",
            "MVP Developer",
            "VPN Engineer",
            "Junior Python Developer",
        ]
        result = self._run_market_helper(
            f"const titles = {json.dumps(titles)};\n"
            "console.log(JSON.stringify(titles.map((t) => mh.isSeniorTitle(t))));"
        )
        for i in range(7):
            self.assertIsNotNone(result[i], f"Expected exclusion for {titles[i]}")
        for i in range(7, len(titles)):
            self.assertIsNone(result[i], f"Expected non-exclusion for {titles[i]}")

    def test_is_excluded_experience_level_matches_python_contract(self):
        levels = ["Senior", "Lead", "Non-Tech", "Entry", "Junior", "Mid", "Unknown", None, ""]
        result = self._run_market_helper(
            f"const levels = {json.dumps(levels)};\n"
            "console.log(JSON.stringify(levels.map((l) => mh.isExcludedExperienceLevel(l))));"
        )
        self.assertEqual(result, [True, True, True, False, False, False, False, False, False])


ANALYTICS_PAGE_FILE = WEB_SRC / "app" / "analytics" / "page.tsx"
ANALYTICS_WORKSPACE_FILE = WEB_SRC / "components" / "AnalyticsWorkspace.tsx"
ANALYTICS_CHARTS_FILE = WEB_SRC / "components" / "AnalyticsCharts.tsx"
SKILL_GAP_MATCHER_FILE = WEB_SRC / "components" / "SkillGapMatcher.tsx"


class TestAnalyticsRedesignHygiene(unittest.TestCase):
    def test_analytics_removes_hardcoded_259_and_internal_jargon(self):
        forbidden = (
            "259 Thailand Tech Jobs",
            "CONTINUOUS INGESTION METRICS",
            "Tech Cluster Index",
            "Live LibSQL Telemetry",
            "Deduplication: True",
            "Dominant Cloud Tier",
        )
        files = [ANALYTICS_PAGE_FILE, SKILL_GAP_MATCHER_FILE, ANALYTICS_CHARTS_FILE]
        for path in files:
            content = path.read_text(encoding="utf-8")
            rel = str(path.relative_to(ROOT))
            for phrase in forbidden:
                self.assertNotIn(phrase, content, f"Forbidden jargon {phrase!r} remains in {rel}")

    def test_analytics_page_uses_workspace_and_empty_initial_stack(self):
        content = ANALYTICS_PAGE_FILE.read_text(encoding="utf-8")
        self.assertIn("AnalyticsWorkspace", content)
        self.assertIn("calculateSkillGap([])", content)
        self.assertNotIn('calculateSkillGap(["Python", "FastAPI"])', content)
        self.assertIn('href="/"', content)

    def test_analytics_charts_removes_pie_chart_and_supports_role_and_stack_sync(self):
        content = ANALYTICS_CHARTS_FILE.read_text(encoding="utf-8")
        self.assertNotIn("PieChart", content)
        self.assertNotIn("recharts", content)
        self.assertIn("Cloud & Tools", content)
        self.assertIn("onToggleSkill", content)
        self.assertIn("roleBreakdown", content)

    def test_skill_gap_excludes_zero_percent_blueprint_matches(self):
        turso_content = TURSO_TS_FILE.read_text(encoding="utf-8")
        self.assertRegex(
            turso_content,
            r"\.filter\(\s*\(?b(?:\s*:\s*[^)]+)?\)?\s*=>\s*b\.matchPercentage\s*>\s*0\s*\)",
        )
        matcher_content = SKILL_GAP_MATCHER_FILE.read_text(encoding="utf-8")
        self.assertIn("onAddSkill", matcher_content)
        self.assertRegex(
            matcher_content,
            r"<button[^>]*onClick=\{[^}]*onAddSkill\(",
        )

    def test_analytics_workspace_renders_skill_gap_before_demand_explorer(self):
        self.assertTrue(
            ANALYTICS_WORKSPACE_FILE.is_file(),
            f"Missing workspace component: {ANALYTICS_WORKSPACE_FILE.relative_to(ROOT)}",
        )
        content = ANALYTICS_WORKSPACE_FILE.read_text(encoding="utf-8")
        sg_idx = content.index("<SkillGapMatcher")
        charts_idx = content.index("<AnalyticsCharts")
        self.assertLess(sg_idx, charts_idx)


class TestMarketHelpersRedesignBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_market_helper(self, script_body: str) -> object:
        helper_runner = TestMarketHelpersBehavior()
        return helper_runner._run_market_helper(script_body)

    def test_canonicalize_skill_merges_data_analytics_and_classifies_dotnet_as_framework(self):
        result = self._run_market_helper(
            "console.log(JSON.stringify({"
            "da1: mh.canonicalizeSkill('Data Analysis').canonical,"
            "da2: mh.canonicalizeSkill('Data Analytics').canonical,"
            "dotnetCat: mh.classifySkillCategory('.NET', 'language'),"
            "daCat: mh.classifySkillCategory('Data Analytics', 'language')"
            "}));"
        )
        self.assertEqual(result["da1"], "Data Analytics")
        self.assertEqual(result["da2"], "Data Analytics")
        self.assertEqual(result["dotnetCat"], "framework")
        self.assertEqual(result["daCat"], "tool")

    def test_is_generic_noise_skill_filters_cloud_it_infrastructure_and_nosql(self):
        terms = ["Cloud", "IT Infrastructure", "NoSQL", "Docker", "PostgreSQL", "Python"]
        result = self._run_market_helper(
            f"const terms = {json.dumps(terms)};\n"
            "console.log(JSON.stringify(terms.map((t) => mh.isGenericNoiseSkill(t))));"
        )
        self.assertEqual(result, [True, True, True, False, False, False])

    def test_classify_job_role_handles_english_and_thai_titles_and_skill_fallback(self):
        cases = [
            ("Junior Backend Engineer", None),
            ("นักพัฒนาฟรอนต์เอนด์", None),
            ("Full-Stack Developer", None),
            ("Data Analyst", None),
            ("AI Engineer", None),
            ("DevOps Engineer", None),
            ("Software Engineer", ["React", "Node.js"]),
        ]
        result = self._run_market_helper(
            f"const cases = {json.dumps(cases)};\n"
            "console.log(JSON.stringify(cases.map(([t, s]) => mh.classifyJobRole(t, s))));"
        )
        self.assertEqual(
            result,
            ["Backend", "Frontend", "Full-Stack", "Data", "AI/ML", "DevOps", "Full-Stack"],
        )

    def test_aggregate_market_rows_produces_consistent_denominator_role_filters_and_tools(self):
        rows = [
            {
                "job_id": "sr_1",
                "title": "Senior Python Engineer",
                "experience_level": "Senior",
                "skills": ["Python"],
            },
            {
                "job_id": "noise_1",
                "title": "IT Support",
                "experience_level": "Entry",
                "skills": ["Cloud"],
            },
            {
                "job_id": "be_1",
                "title": "Junior Backend Engineer",
                "experience_level": "Junior",
                "skills": ["Python", "Docker", "REST API", "Cloud"],
            },
            {
                "job_id": "fe_1",
                "title": "Junior Frontend Developer",
                "experience_level": "Junior",
                "skills": ["TypeScript", "React", "GitHub Actions"],
            },
        ]
        result = self._run_market_helper(
            f"const rows = {json.dumps(rows)};\n"
            "console.log(JSON.stringify(mh.aggregateMarketRows(rows)));"
        )
        self.assertEqual(result["analyzedPostingsCount"], 3)
        self.assertEqual(result["jobsWithSkillsCount"], 2)
        self.assertEqual(result["skillsByRole"]["All"]["jobCount"], 2)
        self.assertEqual(result["skillsByRole"]["Backend"]["jobCount"], 1)
        cloud_tool_names = [item["name"] for item in result["cloudAndTools"]]
        self.assertIn("REST API", cloud_tool_names)
        self.assertIn("GitHub Actions", cloud_tool_names)
        all_names = [item["name"] for item in result["skillsByRole"]["All"]["all"]]
        self.assertNotIn("Cloud", all_names)

    def test_aggregate_market_rows_computes_salary_min_max_avg_with_sample_floor(self):
        rows = [
            {
                "job_id": f"py_{i}",
                "title": "Junior Python Developer",
                "experience_level": "Junior",
                "min_salary": 30000 + i * 5000,
                "max_salary": 40000 + i * 5000,
                "currency": "THB",
                "skills": ["Python"],
            }
            for i in range(5)
        ] + [
            {
                "job_id": f"go_{i}",
                "title": "Junior Go Developer",
                "experience_level": "Junior",
                "min_salary": 45000,
                "max_salary": 55000,
                "currency": "THB",
                "skills": ["Go"],
            }
            for i in range(2)
        ] + [
            {
                "job_id": "usd_1",
                "title": "Junior Python Developer",
                "experience_level": "Junior",
                "min_salary": 90000,
                "max_salary": 100000,
                "currency": "USD",
                "skills": ["Python"],
            }
        ]
        result = self._run_market_helper(
            f"const rows = {json.dumps(rows)};\n"
            "console.log(JSON.stringify(mh.aggregateMarketRows(rows)));"
        )
        comp = {item["skill"]: item for item in result["topCompensatedSkills"]}
        self.assertIn("Python", comp)
        self.assertEqual(comp["Python"]["sample_count"], 5)
        self.assertEqual(comp["Python"]["min_salary"], 30000)
        self.assertEqual(comp["Python"]["max_salary"], 60000)
        self.assertEqual(comp["Python"]["avg_salary"], 45000)
        self.assertNotIn("Go", comp)

    def test_merge_skill_stats_rows_filters_generic_noise_and_moves_dotnet_out_of_languages(self):
        rows = [
            {"skill": "Cloud", "category": "cloud", "job_count": 30},
            {"skill": "IT Infrastructure", "category": "cloud", "job_count": 20},
            {"skill": "NoSQL", "category": "database", "job_count": 15},
            {"skill": ".NET", "category": "language", "job_count": 12},
            {"skill": "Data Analysis", "category": "language", "job_count": 10},
            {"skill": "Python", "category": "language", "job_count": 40},
        ]
        result = self._run_market_helper(
            f"const rows = {json.dumps(rows)};\n"
            "console.log(JSON.stringify(mh.mergeSkillStatsRows(rows, 100)));"
        )
        self.assertEqual([x["name"] for x in result["languages"]], ["Python"])
        self.assertEqual([x["name"] for x in result["frameworks"]], [".NET"])
        self.assertEqual([x["name"] for x in result["cloudAndTools"]], ["Data Analytics"])
        all_returned = (
            [x["name"] for x in result["languages"]]
            + [x["name"] for x in result["clouds"]]
            + [x["name"] for x in result["databases"]]
            + [x["name"] for x in result["frameworks"]]
            + [x["name"] for x in result["cloudAndTools"]]
        )
        for noise in ("Cloud", "IT Infrastructure", "NoSQL"):
            self.assertNotIn(noise, all_returned)


class TestTursoSqlSchemaParity(unittest.TestCase):
    def _extract_sql_literals(self, source_section: str) -> list[str]:
        pattern = re.compile(
            r"turso\.execute\(\s*([`\"'])\s*(SELECT\b[\s\S]*?)\1\s*\)",
            re.IGNORECASE,
        )
        return [match.group(2).strip() for match in pattern.finditer(source_section)]

    def test_turso_ts_queries_match_python_sqlite_schema(self):
        turso_content = TURSO_TS_FILE.read_text(encoding="utf-8")

        market_fn_match = re.search(
            r"export async function getMarketAnalytics\(\)[\s\S]*?export const getAnalyticsData",
            turso_content,
        )
        self.assertIsNotNone(market_fn_match)
        market_sqls = self._extract_sql_literals(market_fn_match.group(0))
        self.assertGreaterEqual(len(market_sqls), 3)

        skill_gap_fn_match = re.search(
            r"export async function getSkillGapBaseData\(\)[\s\S]*?export async function calculateSkillGap",
            turso_content,
        )
        self.assertIsNotNone(skill_gap_fn_match)
        skill_gap_sqls = self._extract_sql_literals(skill_gap_fn_match.group(0))
        self.assertGreaterEqual(len(skill_gap_sqls), 3)

        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        try:
            for stmt in SCHEMA_STATEMENTS:
                conn.execute(stmt)

            conn.execute(
                """
                INSERT INTO jobs (
                    id, title, company, url, location, salary, work_type,
                    raw_content, source, min_salary, max_salary, currency
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "jobsdb_1001",
                    "Junior Backend Developer",
                    "Acme Tech",
                    "https://example.test/jobs/1001",
                    "Bangkok",
                    "35,000 - 45,000 THB",
                    "Full-time",
                    "Python FastAPI PostgreSQL",
                    "jobsdb",
                    35000,
                    45000,
                    "THB",
                ),
            )
            conn.execute(
                """
                INSERT INTO skills_extracted (
                    job_id, skill_name, category, experience_level,
                    must_have_skills, nice_to_have_skills, frameworks,
                    databases, cloud_infra, tools
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "jobsdb_1001",
                    "Python",
                    "language",
                    "Junior",
                    "Python, FastAPI",
                    "Docker",
                    "FastAPI",
                    "PostgreSQL",
                    "AWS",
                    "Git",
                ),
            )
            conn.execute(
                """
                INSERT INTO skill_stats (skill, category, job_count, salary_count, avg_salary_thb)
                VALUES (?, ?, ?, ?, ?)
                """,
                ("Python", "language", 1, 1, 40000),
            )
            conn.commit()

            market_join_rows = conn.execute(market_sqls[0]).fetchall()
            self.assertEqual(len(market_join_rows), 1)
            market_row = dict(market_join_rows[0])
            self.assertEqual(market_row["job_title"], "Junior Backend Developer")
            self.assertEqual(market_row["min_salary"], 35000)
            self.assertEqual(market_row["max_salary"], 45000)
            self.assertEqual(market_row["currency"], "THB")

            for sql in market_sqls[1:]:
                rows = conn.execute(sql).fetchall()
                self.assertEqual(len(rows), 1)

            gap_join_rows = conn.execute(skill_gap_sqls[0]).fetchall()
            self.assertEqual(len(gap_join_rows), 1)
            self.assertEqual(dict(gap_join_rows[0])["job_title"], "Junior Backend Developer")

            comp_rows = conn.execute(skill_gap_sqls[1]).fetchall()
            self.assertEqual(len(comp_rows), 1)
            comp_row = dict(comp_rows[0])
            self.assertEqual(comp_row["job_title"], "Junior Backend Developer")
            self.assertEqual(comp_row["mid_salary"], 40000.0)

            for sql in skill_gap_sqls[2:]:
                rows = conn.execute(sql).fetchall()
                self.assertEqual(len(rows), 1)
        finally:
            conn.close()

        self.assertIsNone(
            re.search(r"\bs\.skill\b", turso_content),
            "Non-existent column s.skill found in web/src/lib/turso.ts",
        )


JOBS_PAGE_FILE = WEB_SRC / "app" / "jobs" / "page.tsx"
JOBS_EXPLORER_FILE = WEB_SRC / "components" / "JobsExplorer.tsx"
JOBS_SKELETON_FILE = WEB_SRC / "components" / "JobsSkeleton.tsx"
NAVBAR_FILE = WEB_SRC / "components" / "Navbar.tsx"
SITEMAP_FILE = WEB_SRC / "app" / "sitemap.ts"
SKILL_GAP_TYPES_FILE = WEB_SRC / "lib" / "skill-gap-types.ts"


class TestJobsFeatureHygiene(unittest.TestCase):
    def test_jobs_page_uses_isr_and_suspense_explorer(self):
        self.assertTrue(
            JOBS_PAGE_FILE.is_file(),
            f"Missing jobs page: {JOBS_PAGE_FILE.relative_to(ROOT)}",
        )
        content = JOBS_PAGE_FILE.read_text(encoding="utf-8")
        self.assertRegex(content, r"export\s+const\s+revalidate\s*=\s*3600\b")
        self.assertIn("getJuniorJobPostings", content)
        self.assertIn("<Suspense", content)
        self.assertIn("<JobsExplorer", content)
        self.assertTrue(
            JOBS_SKELETON_FILE.is_file(),
            f"Missing jobs skeleton: {JOBS_SKELETON_FILE.relative_to(ROOT)}",
        )

    def test_navbar_sitemap_and_revalidate_include_jobs_route(self):
        navbar = NAVBAR_FILE.read_text(encoding="utf-8")
        sitemap = SITEMAP_FILE.read_text(encoding="utf-8")
        revalidate = REVALIDATE_ROUTE_FILE.read_text(encoding="utf-8")

        self.assertRegex(navbar, r"""href:\s*["']/jobs["']""")
        self.assertIn("/jobs", sitemap)
        self.assertRegex(revalidate, r"""revalidatePath\(\s*["']/jobs["']\s*\)""")
        self.assertIn('"/jobs"', revalidate)

    def test_jobs_explorer_uses_safe_external_links_and_pagination(self):
        self.assertTrue(
            JOBS_EXPLORER_FILE.is_file(),
            f"Missing jobs explorer: {JOBS_EXPLORER_FILE.relative_to(ROOT)}",
        )
        content = JOBS_EXPLORER_FILE.read_text(encoding="utf-8")
        self.assertIn('rel="noopener noreferrer"', content)
        self.assertIn('target="_blank"', content)
        self.assertIn("filterJobPostings", content)
        self.assertIn("parseSkillsQueryParam", content)
        self.assertNotIn("javascript:", content.lower())

    def test_skill_gap_matcher_renders_matching_jobs_and_links_to_jobs_page(self):
        types_content = SKILL_GAP_TYPES_FILE.read_text(encoding="utf-8")
        turso_content = TURSO_TS_FILE.read_text(encoding="utf-8")
        matcher_content = SKILL_GAP_MATCHER_FILE.read_text(encoding="utf-8")

        self.assertIn("matchedJobs", types_content)
        self.assertIn("rankMatchingJobs", turso_content)
        self.assertIn("matchedJobs", matcher_content)
        self.assertIn("/jobs?skills=", matcher_content)
        self.assertIn('rel="noopener noreferrer"', matcher_content)

    def test_turso_ts_jobs_and_skill_gap_sql_match_python_sqlite_schema(self):
        turso_content = TURSO_TS_FILE.read_text(encoding="utf-8")

        jobs_fn_match = re.search(
            r"export async function getJuniorJobPostings[\s\S]*?export async function getMarketAnalytics",
            turso_content,
        )
        self.assertIsNotNone(jobs_fn_match, "getJuniorJobPostings not found in web/src/lib/turso.ts")
        jobs_sql_match = re.search(
            r"turso\.execute\(\s*\{\s*sql:\s*([`\"'])\s*(SELECT\b[\s\S]*?)\1",
            jobs_fn_match.group(0),
            re.IGNORECASE,
        )
        self.assertIsNotNone(jobs_sql_match, "Parameterized SQL query not found in getJuniorJobPostings")
        jobs_sql = jobs_sql_match.group(2).strip()

        gap_fn_match = re.search(
            r"export async function getSkillGapBaseData\(\)[\s\S]*?export async function calculateSkillGap",
            turso_content,
        )
        self.assertIsNotNone(gap_fn_match)
        gap_sql_match = re.search(
            r"turso\.execute\(\s*([`\"'])\s*(SELECT\b[\s\S]*?)\1\s*\)",
            gap_fn_match.group(0),
            re.IGNORECASE,
        )
        self.assertIsNotNone(gap_sql_match)
        gap_sql = gap_sql_match.group(2).strip()

        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        try:
            for stmt in SCHEMA_STATEMENTS:
                conn.execute(stmt)

            conn.execute(
                """
                INSERT INTO jobs (
                    id, title, company, url, location, salary, work_type,
                    raw_content, source, min_salary, max_salary, currency, posted_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "jobthai_2001",
                    "Junior Backend Developer",
                    "Acme Tech",
                    "https://www.jobthai.com/en/company/job/2001",
                    "Bangkok",
                    "35,000 - 45,000 THB",
                    "Full-time",
                    "Python FastAPI PostgreSQL",
                    "jobthai",
                    35000,
                    45000,
                    "THB",
                    "2026-12-01T08:00:00Z",
                ),
            )
            conn.execute(
                """
                INSERT INTO skills_extracted (
                    job_id, skill_name, category, experience_level,
                    must_have_skills, nice_to_have_skills, frameworks,
                    databases, cloud_infra, tools
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "jobthai_2001",
                    "Python",
                    "language",
                    "Junior",
                    "Python, FastAPI",
                    "Docker",
                    "FastAPI",
                    "PostgreSQL",
                    "AWS",
                    "Git",
                ),
            )
            conn.commit()

            jobs_rows = conn.execute(jobs_sql, (50,)).fetchall()
            self.assertEqual(len(jobs_rows), 1)
            j_row = dict(jobs_rows[0])
            for key in ("id", "title", "company", "url", "source", "min_salary", "max_salary", "currency", "posted_at"):
                self.assertIn(key, j_row)
            self.assertEqual(j_row["company"], "Acme Tech")
            self.assertEqual(j_row["url"], "https://www.jobthai.com/en/company/job/2001")

            gap_rows = conn.execute(gap_sql).fetchall()
            self.assertEqual(len(gap_rows), 1)
            g_row = dict(gap_rows[0])
            for key in ("job_title", "company", "url", "source", "min_salary", "max_salary", "currency", "posted_at"):
                self.assertIn(key, g_row)
        finally:
            conn.close()


class TestJobsHelpersBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_market_helper(self, script_body: str) -> object:
        helper_runner = TestMarketHelpersBehavior()
        return helper_runner._run_market_helper(script_body)

    def test_sanitize_external_url_allows_http_https_and_blocks_xss_schemes(self):
        inputs = [
            "https://www.jobthai.com/en/company/job/123",
            "http://jobs.blognone.com/job/abc",
            "javascript:alert(1)",
            "JAVASCRIPT:void(0)",
            "data:text/html,<script>x</script>",
            "vbscript:msgbox(1)",
            "file:///etc/passwd",
            "not-a-url",
            "",
            None,
        ]
        result = self._run_market_helper(
            f"const inputs = {json.dumps(inputs)};\n"
            "console.log(JSON.stringify(inputs.map((u) => mh.sanitizeExternalUrl(u))));"
        )
        self.assertEqual(
            result,
            [
                "https://www.jobthai.com/en/company/job/123",
                "http://jobs.blognone.com/job/abc",
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                None,
            ],
        )

    def test_normalize_job_source_resolves_source_and_id_prefix(self):
        cases = [
            ("jobthai", "x"),
            ("Blognone", "x"),
            (None, "jobthai_123"),
            ("", "blognone_abc"),
            (None, "jobsdb_99"),
            (None, "other_1"),
        ]
        result = self._run_market_helper(
            f"const cases = {json.dumps(cases)};\n"
            "console.log(JSON.stringify(cases.map(([s, id]) => mh.normalizeJobSource(s, id))));"
        )
        self.assertEqual(
            result,
            ["JobThai", "Blognone", "JobThai", "Blognone", "JobsDB", "Other"],
        )

    def test_parse_skills_query_param_handles_csv_and_single_skill_deduped(self):
        result = self._run_market_helper(
            'console.log(JSON.stringify(mh.parseSkillsQueryParam("python, SQL, py, NextJS", "sql")));'
        )
        self.assertEqual(result, ["Python", "SQL", "Next.js"])

    def test_filter_job_postings_applies_query_role_source_skills_and_salary_only(self):
        jobs = [
            {
                "id": "jobthai_1",
                "title": "Junior Python Backend Developer",
                "company": "Alpha FinTech",
                "url": "https://www.jobthai.com/en/company/job/1",
                "source": "JobThai",
                "location": "Bangkok",
                "salaryText": "35,000 - 45,000 THB",
                "minSalary": 35000,
                "maxSalary": 45000,
                "currency": "THB",
                "postedAt": "2026-12-01",
                "experienceLevel": "Junior",
                "role": "Backend",
                "skills": ["Python", "SQL", "Docker"],
            },
            {
                "id": "blognone_2",
                "title": "Junior Frontend React Developer",
                "company": "Beta Studio",
                "url": "https://jobs.blognone.com/job/2",
                "source": "Blognone",
                "location": "Remote",
                "salaryText": None,
                "minSalary": None,
                "maxSalary": None,
                "currency": None,
                "postedAt": "2026-12-02",
                "experienceLevel": "Entry",
                "role": "Frontend",
                "skills": ["TypeScript", "React"],
            },
            {
                "id": "jobthai_3",
                "title": "Junior Python Data Engineer",
                "company": "Gamma Analytics",
                "url": "https://www.jobthai.com/en/company/job/3",
                "source": "JobThai",
                "location": "Chiang Mai",
                "salaryText": "40,000 THB",
                "minSalary": 40000,
                "maxSalary": 40000,
                "currency": "THB",
                "postedAt": "2026-11-28",
                "experienceLevel": "Junior",
                "role": "Data",
                "skills": ["Python"],
            },
        ]
        result = self._run_market_helper(
            f"const jobs = {json.dumps(jobs)};\n"
            "console.log(JSON.stringify({"
            'byQuery: mh.filterJobPostings(jobs, { query: "beta" }).map((j) => j.id),'
            'byRole: mh.filterJobPostings(jobs, { role: "Frontend" }).map((j) => j.id),'
            'bySource: mh.filterJobPostings(jobs, { source: "JobThai" }).map((j) => j.id),'
            'bySalary: mh.filterJobPostings(jobs, { salaryOnly: true }).map((j) => j.id),'
            'bySkills: mh.filterJobPostings(jobs, { skills: ["Python", "SQL"] }).map((j) => j.id),'
            "}));"
        )
        self.assertEqual(result["byQuery"], ["blognone_2"])
        self.assertEqual(result["byRole"], ["blognone_2"])
        self.assertEqual(result["bySource"], ["jobthai_1", "jobthai_3"])
        self.assertEqual(result["bySalary"], ["jobthai_1", "jobthai_3"])
        self.assertEqual(result["bySkills"], ["jobthai_1", "jobthai_3"])

    def test_rank_matching_jobs_excludes_zero_match_and_sorts_by_match_then_date(self):
        jobs = [
            {
                "id": "job_old_100",
                "title": "Backend Engineer",
                "company": "Old Co",
                "url": "https://www.jobthai.com/en/company/job/1",
                "source": "JobThai",
                "location": "Bangkok",
                "salaryText": None,
                "minSalary": None,
                "maxSalary": None,
                "currency": None,
                "postedAt": "2026-11-15T00:00:00Z",
                "experienceLevel": "Junior",
                "role": "Backend",
                "skills": ["Python", "SQL"],
            },
            {
                "id": "job_new_100",
                "title": "Python Backend",
                "company": "New Co",
                "url": "https://jobs.blognone.com/job/2",
                "source": "Blognone",
                "location": "Bangkok",
                "salaryText": "45,000 THB",
                "minSalary": 45000,
                "maxSalary": 45000,
                "currency": "THB",
                "postedAt": "2026-12-01T00:00:00Z",
                "experienceLevel": "Junior",
                "role": "Backend",
                "skills": ["Python", "SQL"],
            },
            {
                "id": "job_half_50",
                "title": "Full Stack Dev",
                "company": "Half Co",
                "url": "https://www.jobthai.com/en/company/job/3",
                "source": "JobThai",
                "location": "Bangkok",
                "salaryText": None,
                "minSalary": None,
                "maxSalary": None,
                "currency": None,
                "postedAt": "2026-12-02T00:00:00Z",
                "experienceLevel": "Junior",
                "role": "Full-Stack",
                "skills": ["Python", "React"],
            },
            {
                "id": "job_zero",
                "title": "iOS Developer",
                "company": "Zero Co",
                "url": "https://www.jobthai.com/en/company/job/4",
                "source": "JobThai",
                "location": "Bangkok",
                "salaryText": None,
                "minSalary": None,
                "maxSalary": None,
                "currency": None,
                "postedAt": "2026-12-03T00:00:00Z",
                "experienceLevel": "Junior",
                "role": "Other",
                "skills": ["Swift"],
            },
        ]
        result = self._run_market_helper(
            f"const jobs = {json.dumps(jobs)};\n"
            'console.log(JSON.stringify(mh.rankMatchingJobs(jobs, ["Python", "SQL"])));'
        )
        self.assertEqual([r["id"] for r in result], ["job_new_100", "job_old_100", "job_half_50"])
        self.assertEqual(result[0]["matchPercentage"], 100)
        self.assertEqual(result[2]["matchPercentage"], 50)
        self.assertEqual(result[2]["matchedSkills"], ["Python"])
        self.assertEqual(result[2]["missingSkills"], ["React"])


FORMAT_TS_FILE = WEB_SRC / "lib" / "format.ts"
HOME_PAGE_FILE = WEB_SRC / "app" / "page.tsx"
BLUEPRINT_CATALOG_FILE = WEB_SRC / "components" / "BlueprintCatalog.tsx"
BLUEPRINT_READER_FILE = WEB_SRC / "components" / "BlueprintReader.tsx"
SCRAPER_CRON_FILE = ROOT / ".github" / "workflows" / "scraper_cron.yml"


class TestHomeAndBlueprintUxHygiene(unittest.TestCase):
    def test_navbar_and_home_remove_debug_jargon_and_keep_jobs_link(self):
        navbar = NAVBAR_FILE.read_text(encoding="utf-8")
        self.assertNotIn("Obsidian Hub // V2", navbar)
        self.assertRegex(navbar, r"""href:\s*["']/jobs["']""")

        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        self.assertNotIn("TECH INGESTION ENGINE", home)
        self.assertNotIn("distributed locking", home)

        catalog = BLUEPRINT_CATALOG_FILE.read_text(encoding="utf-8")
        self.assertNotIn("Gemini Synthesis", catalog)
        self.assertNotIn("Curated Archetype", catalog)
        self.assertNotIn("Spec View", catalog)
        self.assertIn("View Blueprint", catalog)
        self.assertIn("Cloud & DevOps", catalog)

    def test_blueprint_reader_fixes_pre_nesting_and_removes_duplicate_jargon(self):
        reader = BLUEPRINT_READER_FILE.read_text(encoding="utf-8")
        self.assertRegex(reader, r"\bpre\s*\(\s*\{?\s*children")
        self.assertIn("stripBlueprintLeadMetadata", reader)
        self.assertNotIn("Gemini 3.8 Flash (temperature 0.2)", reader)
        self.assertNotIn("Curated Archetype (Offline Fallback)", reader)
        self.assertNotIn("Spec Identifier", reader)
        self.assertNotIn(">Spec<", reader)
        self.assertIn("Copy Markdown", reader)
        self.assertIn(">Copy<", reader)

    def test_blueprint_reader_links_to_jobs_and_analytics_with_section_explainers(self):
        reader = BLUEPRINT_READER_FILE.read_text(encoding="utf-8")
        self.assertIn("/jobs?skills=", reader)
        self.assertIn('href="/analytics"', reader)
        lowered = reader.lower()
        for heading in (
            "system boundary",
            "walking skeleton",
            "contracts",
            "failure modes & recovery",
        ):
            self.assertIn(heading, lowered)

    def test_scraper_cron_uses_node24_action_versions_and_jobthai_source(self):
        workflow = SCRAPER_CRON_FILE.read_text(encoding="utf-8")
        self.assertIn("actions/checkout@v6", workflow)
        self.assertIn("actions/cache/restore@v5", workflow)
        self.assertIn("actions/cache/save@v5", workflow)
        self.assertIn("astral-sh/setup-uv@v7", workflow)
        self.assertIn("--sources jobthai", workflow)


class TestFormatHelpersBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_format_helper(self, script_body: str) -> object:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "format.mts"
            mts_file.write_text(
                FORMAT_TS_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                f'import * as fmt from {json.dumps(mts_file.as_uri())};\n{script_body}\n',
                encoding="utf-8",
            )
            env = {**os.environ, "TZ": "Asia/Bangkok"}
            proc = subprocess.run(
                ["node", str(runner)],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
                env=env,
            )
            self.assertEqual(
                proc.returncode,
                0,
                f"Node exited with {proc.returncode}: {proc.stderr}",
            )
            lines = [line for line in proc.stdout.splitlines() if line.strip()]
            self.assertTrue(lines, f"No stdout from node; stderr={proc.stderr!r}")
            return json.loads(lines[-1])

    def test_format_date_uses_utc_deterministically_for_iso_and_sqlite_timestamps(self):
        result = self._run_format_helper(
            'console.log(JSON.stringify({'
            'sqlite: fmt.formatDate("2026-11-30 18:30:00"),'
            'iso: fmt.formatDate("2026-11-30T18:30:00Z"),'
            'empty: fmt.formatDate("")'
            '}));'
        )
        self.assertEqual(result["sqlite"], "Nov 30, 2026")
        self.assertEqual(result["iso"], "Nov 30, 2026")
        self.assertEqual(result["empty"], "Recent")

    def test_classify_blueprint_category_covers_devops_and_all_six_roles(self):
        roles = [
            "DevOps / Cloud / Platform Engineer",
            "Backend Engineer",
            "Frontend Engineer",
            "Fullstack Engineer",
            "Data Engineer / Data Analyst",
            "AI / ML / Computer Vision Engineer",
            "Systems Integration Specialist",
        ]
        result = self._run_format_helper(
            f"const roles = {json.dumps(roles)};\n"
            "console.log(JSON.stringify(roles.map((r) => fmt.classifyBlueprintCategory(r))));"
        )
        self.assertEqual(
            result,
            [
                "CLOUD_DEVOPS",
                "BACKEND",
                "FULLSTACK",
                "FULLSTACK",
                "DATA_AI",
                "DATA_AI",
                "BACKEND",
            ],
        )

    def test_strip_blueprint_lead_metadata_removes_frontmatter_h1_and_lead_blockquote_only(self):
        sample = (
            '---\ntitle: "Test"\nrole: "Backend Engineer"\n---\n\n'
            "# Test Blueprint\n\n"
            "> **Role:** Backend Engineer\n"
            "> **Domain:** FinTech\n"
            "> **Difficulty:** Beginner\n"
            "> **Stack:** Python, Docker\n"
            "> **Provenance:** Gemini 3.8 Flash (LLM)\n\n"
            "## Core Problem\n\n"
            "Build idempotent endpoints.\n\n"
            "> Note: Keep this body callout.\n"
        )
        result = self._run_format_helper(
            f"const md = {json.dumps(sample)};\n"
            "console.log(JSON.stringify(fmt.stripBlueprintLeadMetadata(md)));"
        )
        self.assertNotIn('title: "Test"', result)
        self.assertNotIn("# Test Blueprint", result)
        self.assertNotIn("**Provenance:**", result)
        self.assertTrue(result.startswith("## Core Problem"))
        self.assertIn("> Note: Keep this body callout.", result)


GLOBE_MATH_FILE = WEB_SRC / "lib" / "globe-math.ts"
THREE_CANVAS_FILE = WEB_SRC / "components" / "ThreeCanvas.tsx"
HOME_PAGE_FILE = WEB_SRC / "app" / "page.tsx"


class TestGlobeMathBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_globe_math(self, script_body: str) -> object:
        self.assertTrue(
            GLOBE_MATH_FILE.exists(),
            f"Missing pure globe math module: {GLOBE_MATH_FILE}",
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "globe-math.mts"
            mts_file.write_text(
                GLOBE_MATH_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                f'import * as globe from {json.dumps(mts_file.as_uri())};\n{script_body}\n',
                encoding="utf-8",
            )
            proc = subprocess.run(
                ["node", str(runner)],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
            )
            self.assertEqual(
                proc.returncode,
                0,
                f"Node exited with {proc.returncode}: {proc.stderr}",
            )
            lines = [line for line in proc.stdout.splitlines() if line.strip()]
            self.assertTrue(lines, f"No stdout from node; stderr={proc.stderr!r}")
            return json.loads(lines[-1])

    def test_lat_lon_to_vector3_places_bangkok_and_hubs_on_sphere_surface(self):
        result = self._run_globe_math(
            "const r = 13.5;\n"
            "const hubs = globe.TECH_HUBS.map((h) => ({\n"
            "  id: h.id,\n"
            "  v: globe.latLonToVector3(h.lat, h.lon, r),\n"
            "}));\n"
            "const north = globe.latLonToVector3(90, 0, r);\n"
            "const south = globe.latLonToVector3(-90, 0, r);\n"
            "const initRot = globe.computeInitialGlobeRotation(globe.BANGKOK_HUB.lat, globe.BANGKOK_HUB.lon);\n"
            "console.log(JSON.stringify({ bangkok: globe.BANGKOK_HUB, hubs, north, south, initRot }));"
        )
        self.assertEqual(result["bangkok"]["lat"], 13.7563)
        self.assertEqual(result["bangkok"]["lon"], 100.5018)
        self.assertEqual(len(result["hubs"]), 6)
        for item in result["hubs"]:
            v = item["v"]
            mag = (v["x"] ** 2 + v["y"] ** 2 + v["z"] ** 2) ** 0.5
            self.assertAlmostEqual(mag, 13.5, delta=1e-6, msg=item["id"])
        self.assertAlmostEqual(result["north"]["y"], 13.5, delta=1e-6)
        self.assertAlmostEqual(result["south"]["y"], -13.5, delta=1e-6)
        self.assertTrue(isinstance(result["initRot"]["rotX"], (int, float)))
        self.assertTrue(isinstance(result["initRot"]["rotY"], (int, float)))

    def test_generate_fibonacci_sphere_points_is_deterministic_and_bounded(self):
        result = self._run_globe_math(
            "const a = globe.generateFibonacciSpherePoints(128, 13.5);\n"
            "const b = globe.generateFibonacciSpherePoints(128, 13.5);\n"
            "const posA = Array.from(a.positions);\n"
            "const posB = Array.from(b.positions);\n"
            "const wA = Array.from(a.weights);\n"
            "const wB = Array.from(b.weights);\n"
            "console.log(JSON.stringify({ posA, posB, wA, wB }));"
        )
        self.assertEqual(len(result["posA"]), 384)
        self.assertEqual(len(result["wA"]), 128)
        self.assertEqual(result["posA"], result["posB"])
        self.assertEqual(result["wA"], result["wB"])
        for idx in range(128):
            x, y, z = result["posA"][idx * 3 : idx * 3 + 3]
            mag = (x ** 2 + y ** 2 + z ** 2) ** 0.5
            self.assertAlmostEqual(mag, 13.5, delta=1e-5)
            w = result["wA"][idx]
            self.assertGreaterEqual(w, 0.1)
            self.assertLessEqual(w, 1.0)

    def test_compute_arc_control_point_lifts_above_sphere_surface(self):
        result = self._run_globe_math(
            "const r = 13.5;\n"
            "const bkk = globe.latLonToVector3(globe.BANGKOK_HUB.lat, globe.BANGKOK_HUB.lon, r);\n"
            "const sgHub = globe.TECH_HUBS.find((h) => h.id === 'singapore');\n"
            "const sfHub = globe.TECH_HUBS.find((h) => h.id === 'san-francisco');\n"
            "const sg = globe.latLonToVector3(sgHub.lat, sgHub.lon, r);\n"
            "const sf = globe.latLonToVector3(sfHub.lat, sfHub.lon, r);\n"
            "const ctrlSg = globe.computeArcControlPoint(bkk, sg);\n"
            "const ctrlSf = globe.computeArcControlPoint(bkk, sf);\n"
            "console.log(JSON.stringify({\n"
            "  magSg: Math.hypot(ctrlSg.x, ctrlSg.y, ctrlSg.z),\n"
            "  magSf: Math.hypot(ctrlSf.x, ctrlSf.y, ctrlSf.z),\n"
            "}));"
        )
        self.assertGreater(result["magSg"], 13.5)
        self.assertGreater(result["magSf"], 13.5)
        self.assertGreater(result["magSf"], result["magSg"])


class TestThreeCanvasIglooCobeHygiene(unittest.TestCase):
    def test_three_canvas_uses_glsl_shaders_bangkok_hub_and_no_external_textures(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        for needle in (
            "globe-math",
            "ShaderMaterial",
            "QuadraticBezierCurve3",
            "FogExp2",
            "IcosahedronGeometry",
            "BANGKOK_HUB",
            "TECH_HUBS",
        ):
            self.assertIn(needle, content)
        for forbidden in ("TextureLoader", "http://", "https://"):
            self.assertNotIn(forbidden, content)
        for m in re.finditer(
            r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", content
        ):
            edge0, edge1 = float(m.group(1)), float(m.group(2))
            self.assertLess(
                edge0,
                edge1,
                f"GLSL smoothstep requires edge0 < edge1, got: {m.group(0)}",
            )
        self.assertIn("1.0 - smoothstep(0.30, 0.50, dist)", content)
        self.assertIn("0.0001), 3.0)", content)

    def test_three_canvas_handles_webgl_fallback_reduced_motion_visibility_and_disposal(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        self.assertRegex(content, re.compile(r"try\s*\{[\s\S]{0,220}new\s+THREE\.WebGLRenderer"))
        for needle in (
            "prefers-reduced-motion: reduce",
            "IntersectionObserver",
            "visibilitychange",
            "renderer.dispose()",
            "renderer.forceContextLoss()",
        ):
            self.assertIn(needle, content)

    def test_home_page_isolates_hero_stacking_context_with_scrim(self):
        page_content = HOME_PAGE_FILE.read_text(encoding="utf-8")
        canvas_content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        self.assertRegex(page_content, re.compile(r'<section[^>]*className="[^"]*\bisolate\b'))
        self.assertIn("z-[5]", page_content)
        self.assertNotIn("-z-10", page_content)
        self.assertIn("z-0", canvas_content)
        self.assertNotIn("-z-10", canvas_content)


GLOBAL_WEBGL_STAGE_FILE = WEB_SRC / "components" / "GlobalWebGLStage.tsx"
SCROLL_REVEAL_FILE = WEB_SRC / "components" / "ScrollReveal.tsx"
LAYOUT_FILE = WEB_SRC / "app" / "layout.tsx"
GLOBALS_CSS_FILE = WEB_SRC / "app" / "globals.css"
SPOTLIGHT_CARD_FILE = WEB_SRC / "components" / "SpotlightCard.tsx"
JOBS_PAGE_FILE = WEB_SRC / "app" / "jobs" / "page.tsx"
ANALYTICS_PAGE_FILE = WEB_SRC / "app" / "analytics" / "page.tsx"


class TestGlobeMathScrollAndMoodBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )

    def _run_globe_math(self, script_body: str) -> object:
        self.assertTrue(
            GLOBE_MATH_FILE.exists(),
            f"Missing pure globe math module: {GLOBE_MATH_FILE}",
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "globe-math.mts"
            mts_file.write_text(
                GLOBE_MATH_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                f'import * as globe from {json.dumps(mts_file.as_uri())};\n{script_body}\n',
                encoding="utf-8",
            )
            proc = subprocess.run(
                ["node", str(runner)],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
            )
            self.assertEqual(
                proc.returncode,
                0,
                f"Node exited with {proc.returncode}: {proc.stderr}",
            )
            lines = [line for line in proc.stdout.splitlines() if line.strip()]
            self.assertTrue(lines, f"No stdout from node; stderr={proc.stderr!r}")
            return json.loads(lines[-1])

    def test_get_route_mood_maps_all_routes_and_dims_blueprint_reader(self):
        result = self._run_globe_math(
            "const inputs = ['/', '/jobs', '/analytics', '/blueprints/56', null];\n"
            "const moods = inputs.map((p) => globe.getRouteMood(p));\n"
            "console.log(JSON.stringify(moods));"
        )
        self.assertEqual(
            [m["key"] for m in result],
            ["home", "jobs", "analytics", "blueprint", "home"],
        )
        home_mood = result[0]
        bp_mood = result[3]
        self.assertLess(bp_mood["globeOpacity"], home_mood["globeOpacity"])
        self.assertLess(bp_mood["motionScale"], home_mood["motionScale"])
        for mood in result:
            self.assertEqual(len(mood["primaryRgb"]), 3)
            self.assertEqual(len(mood["secondaryRgb"]), 3)

    def test_compute_scroll_camera_rig_clamps_progress_and_adapts_for_mobile(self):
        result = self._run_globe_math(
            "console.log(JSON.stringify({\n"
            "  neg: globe.computeScrollCameraRig(-0.5, false, 'home'),\n"
            "  zero: globe.computeScrollCameraRig(0, false, 'home'),\n"
            "  one: globe.computeScrollCameraRig(1, false, 'home'),\n"
            "  over: globe.computeScrollCameraRig(2.5, false, 'home'),\n"
            "  mob0: globe.computeScrollCameraRig(0, true, 'home'),\n"
            "  mob1: globe.computeScrollCameraRig(1, true, 'home'),\n"
            "}));"
        )
        self.assertEqual(result["neg"], result["zero"])
        self.assertEqual(result["over"], result["one"])
        self.assertGreater(result["one"]["extraRotY"], result["zero"]["extraRotY"])
        self.assertGreater(result["zero"]["globeX"], 0)
        self.assertEqual(result["mob0"]["globeX"], 0)
        self.assertGreater(result["mob0"]["cameraZ"], result["zero"]["cameraZ"])


class TestFullPageWebGLAndGlassUiHygiene(unittest.TestCase):
    def test_layout_mounts_global_webgl_stage_and_home_has_no_duplicate_canvas(self):
        layout = LAYOUT_FILE.read_text(encoding="utf-8")
        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        self.assertIn("GlobalWebGLStage", layout)
        self.assertIn("bg-[#05070d]", layout)
        self.assertNotIn("-z-10", layout)
        self.assertTrue(
            GLOBAL_WEBGL_STAGE_FILE.exists(),
            f"Missing client WebGL wrapper: {GLOBAL_WEBGL_STAGE_FILE}",
        )
        stage = GLOBAL_WEBGL_STAGE_FILE.read_text(encoding="utf-8")
        self.assertIn('"use client"', stage)
        self.assertIn("ssr: false", stage)
        self.assertIn("ThreeCanvas", stage)
        self.assertNotIn("ThreeCanvas", home)

    def test_three_canvas_is_fixed_full_page_with_monopo_unicorn_uniforms_and_glsl_safety(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        for needle in (
            "fixed inset-0",
            "print:hidden",
            "usePathname",
            "getRouteMood",
            "computeScrollCameraRig",
            "uMouse",
            "uMouseVel",
            "uScroll",
            "uColorA",
            "uRayIntensity",
        ):
            self.assertIn(needle, content)
        for m in re.finditer(
            r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", content
        ):
            edge0, edge1 = float(m.group(1)), float(m.group(2))
            self.assertLess(
                edge0,
                edge1,
                f"GLSL smoothstep requires edge0 < edge1, got: {m.group(0)}",
            )
        pow_calls = re.findall(r"(?<!Math\.)\bpow\s*\(", content)
        safe_pow_calls = re.findall(
            r"(?<!Math\.)\bpow\s*\(\s*max\([\s\S]{0,160}?,\s*0\.0001\s*\)",
            content,
        )
        self.assertGreater(len(pow_calls), 0)
        self.assertEqual(
            len(pow_calls),
            len(safe_pow_calls),
            "Every GLSL pow() call must clamp base with max(..., 0.0001)",
        )

    def test_spotlight_card_and_scroll_reveal_implement_glassmorphism_and_reduced_motion(self):
        spotlight = SPOTLIGHT_CARD_FILE.read_text(encoding="utf-8")
        self.assertNotIn("backdrop-blur-xl", spotlight)
        self.assertIn("bg-[#0a0e18]/82", spotlight)
        self.assertIn("onPointerMove", spotlight)
        self.assertIn("pointerType", spotlight)
        self.assertNotIn("bg-[#0d0e12]", spotlight)
        self.assertTrue(
            SCROLL_REVEAL_FILE.exists(),
            f"Missing ScrollReveal component: {SCROLL_REVEAL_FILE}",
        )
        reveal = SCROLL_REVEAL_FILE.read_text(encoding="utf-8")
        self.assertIn('"use client"', reveal)
        self.assertIn("IntersectionObserver", reveal)
        self.assertIn("motion-reduce:", reveal)

    def test_pages_and_globals_css_allow_full_page_webgl_and_hide_canvas_on_print(self):
        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        jobs = JOBS_PAGE_FILE.read_text(encoding="utf-8")
        analytics = ANALYTICS_PAGE_FILE.read_text(encoding="utf-8")
        reader = BLUEPRINT_READER_FILE.read_text(encoding="utf-8")
        css = GLOBALS_CSS_FILE.read_text(encoding="utf-8")

        for needle in ("/jobs", "/analytics", "#catalog", "<ScrollReveal"):
            self.assertIn(needle, home)
        opaque_gradient = "from-[#08080a] via-[#0d0e12]/50 to-[#08080a]"
        self.assertNotIn(opaque_gradient, home)
        self.assertNotIn(opaque_gradient, jobs)
        self.assertNotIn(opaque_gradient, analytics)
        self.assertIn("<ScrollReveal", jobs)
        self.assertIn("<ScrollReveal", analytics)
        self.assertNotIn("backdrop-blur-xl", reader)
        self.assertIn("bg-[#090d17]/", reader)
        self.assertNotIn("from-[#0d0e12]/60 to-[#08080a]", reader)
        self.assertIn(".glass-surface", css)
        self.assertRegex(
            css,
            re.compile(r"@media\s+print\s*\{[\s\S]*\bcanvas\b[\s\S]*display:\s*none\s*!important"),
        )


WEBGL_EVENTS_FILE = WEB_SRC / "lib" / "webgl-events.ts"
MAGNETIC_CURSOR_FILE = WEB_SRC / "components" / "MagneticCursor.tsx"
KINETIC_MARQUEE_FILE = WEB_SRC / "components" / "KineticMarquee.tsx"
ROUTE_TRANSITION_FILE = WEB_SRC / "components" / "RouteTransition.tsx"
SKILL_GAP_MATCHER_FILE = WEB_SRC / "components" / "SkillGapMatcher.tsx"


class TestStudioVisualOverhaulHygiene(unittest.TestCase):
    def test_route_moods_have_distinct_palettes_including_amber_analytics(self):
        major = _node_major_version()
        if major is None or major < 24:
            raise unittest.SkipTest(
                f"Node.js >= 24 required to execute TypeScript module directly (found: {major})"
            )
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            mts_file = tmp_path / "globe-math.mts"
            mts_file.write_text(
                GLOBE_MATH_FILE.read_text(encoding="utf-8"),
                encoding="utf-8",
            )
            runner = tmp_path / "run.mjs"
            runner.write_text(
                f"import * as globe from {json.dumps(mts_file.as_uri())};\n"
                "const routes = ['/', '/jobs', '/analytics', '/blueprints/56'];\n"
                "console.log(JSON.stringify(routes.map((r) => globe.getRouteMood(r))));\n",
                encoding="utf-8",
            )
            proc = subprocess.run(
                ["node", str(runner)],
                capture_output=True,
                text=True,
                timeout=30,
                encoding="utf-8",
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            moods = json.loads(proc.stdout.strip().splitlines()[-1])
        palettes = {
            (tuple(m["primaryRgb"]), tuple(m["secondaryRgb"])) for m in moods
        }
        self.assertEqual(len(palettes), 4)
        analytics_mood = next(m for m in moods if m["key"] == "analytics")
        self.assertGreater(analytics_mood["secondaryRgb"][0], 0.8)

    def test_three_canvas_uses_postprocessing_bloom_chromatic_repulsion_and_pulse_bus(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        for needle in (
            "EffectComposer",
            "RenderPass",
            "UnrealBloomPass",
            "ShaderPass",
            "OutputPass",
            "JHUNT_WEBGL_PULSE_EVENT",
            "uPulse",
            "uChromaStrength",
            "composer",
        ):
            self.assertIn(needle, content)
        for m in re.finditer(
            r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", content
        ):
            self.assertLess(float(m.group(1)), float(m.group(2)), m.group(0))
        pow_calls = re.findall(r"(?<!Math\.)\bpow\s*\(", content)
        safe_pow_calls = re.findall(
            r"(?<!Math\.)\bpow\s*\(\s*max\([\s\S]{0,160}?,\s*0\.0001\s*\)",
            content,
        )
        self.assertEqual(len(pow_calls), len(safe_pow_calls))

    def test_webgl_events_bus_is_ssr_safe_and_wired_into_ui(self):
        self.assertTrue(
            WEBGL_EVENTS_FILE.exists(),
            f"Missing WebGL events module: {WEBGL_EVENTS_FILE}",
        )
        events = WEBGL_EVENTS_FILE.read_text(encoding="utf-8")
        self.assertIn("dispatchWebGLPulse", events)
        self.assertIn('typeof window === "undefined"', events)
        for path in (
            SPOTLIGHT_CARD_FILE,
            BLUEPRINT_CATALOG_FILE,
            SKILL_GAP_MATCHER_FILE,
        ):
            self.assertIn("dispatchWebGLPulse", path.read_text(encoding="utf-8"))

    def test_spotlight_card_has_6_5_deg_tilt_iridescent_border_and_high_contrast_glow(self):
        spotlight = SPOTLIGHT_CARD_FILE.read_text(encoding="utf-8")
        for needle in ("6.5", "translateY(-6px)", "iridescent-border", "280px"):
            self.assertIn(needle, spotlight)

    def test_editorial_hero_marquee_bento_grid_and_no_scrim_wall(self):
        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        catalog = BLUEPRINT_CATALOG_FILE.read_text(encoding="utf-8")
        self.assertNotIn("from-[#05070d]/85", home)
        self.assertRegex(
            home,
            re.compile(r'<section[^>]*className="[^"]*\bisolate\b'),
        )
        section_tag = re.search(r"<section[^>]*>", home)
        self.assertIsNotNone(section_tag)
        self.assertNotIn("border-b", section_tag.group(0))
        for needle in ("clamp(", "scroll-mt-24"):
            self.assertIn(needle, home)
        self.assertNotIn("KineticMarquee", home)
        self.assertFalse(KINETIC_MARQUEE_FILE.exists())
        self.assertIn("lg:col-span-2", catalog)
        self.assertIn("Featured", catalog)

    def test_magnetic_cursor_route_transition_and_nav_overlap_guard(self):
        self.assertTrue(MAGNETIC_CURSOR_FILE.exists())
        cursor = MAGNETIC_CURSOR_FILE.read_text(encoding="utf-8")
        for needle in ("pointer: fine", "prefers-reduced-motion", "print:hidden"):
            self.assertIn(needle, cursor)

        self.assertTrue(ROUTE_TRANSITION_FILE.exists())
        transition = ROUTE_TRANSITION_FILE.read_text(encoding="utf-8")
        self.assertIn("usePathname", transition)
        self.assertIn("dispatchWebGLPulse", transition)

        layout = LAYOUT_FILE.read_text(encoding="utf-8")
        self.assertIn("MagneticCursor", layout)
        self.assertIn("RouteTransition", layout)

        navbar = NAVBAR_FILE.read_text(encoding="utf-8")
        self.assertIn("fixed top-0", navbar)

        css = GLOBALS_CSS_FILE.read_text(encoding="utf-8")
        for needle in (
            "marquee-scroll",
            "hero-line-reveal",
            "iridescent-spin",
            "[data-custom-cursor]",
        ):
            self.assertIn(needle, css)


class TestTask7151HotfixAndPolishHygiene(unittest.TestCase):
    def test_three_canvas_has_zero_mediump_precision_overrides_in_shaders(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        self.assertNotIn("precision mediump float", content)

    def test_three_canvas_uses_linear_obsidian_black_point_and_selective_bloom(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        self.assertNotIn("vec3(0.020, 0.027, 0.051)", content)
        self.assertIn("uColorA * uColorA", content)
        match = re.search(
            r"new\s+UnrealBloomPass\([\s\S]{0,140}?,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,?\s*\)",
            content,
        )
        self.assertIsNotNone(match, "Missing UnrealBloomPass initialization")
        threshold = float(match.group(3))
        self.assertGreaterEqual(threshold, 0.75)

    def test_magnetic_cursor_responsive_lerp_and_no_transform_transition_conflict(self):
        cursor = MAGNETIC_CURSOR_FILE.read_text(encoding="utf-8")
        self.assertNotIn("transition-[width,height,transform]", cursor)
        lerp_match = re.search(
            r"\(targetX\s*-\s*currentX\)\s*\*\s*(\d+(?:\.\d+)?)", cursor
        )
        self.assertIsNotNone(lerp_match, "Missing pointer lerp factor in MagneticCursor.tsx")
        self.assertGreaterEqual(float(lerp_match.group(1)), 0.30)

    def test_navbar_github_aria_label_frosted_marquee_featured_card_and_contrast(self):
        navbar = NAVBAR_FILE.read_text(encoding="utf-8")
        self.assertIn('aria-label="GitHub"', navbar)
        self.assertIn("h-24", navbar)

        self.assertFalse(KINETIC_MARQUEE_FILE.exists())

        catalog = BLUEPRINT_CATALOG_FILE.read_text(encoding="utf-8")
        self.assertIn("extractProblemExcerpt", catalog)

        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        analytics = ANALYTICS_PAGE_FILE.read_text(encoding="utf-8")
        reader = BLUEPRINT_READER_FILE.read_text(encoding="utf-8")
        self.assertIn("text-zinc-200/90", home)
        self.assertIn("text-zinc-200/90", analytics)
        self.assertIn("text-zinc-200 font-mono", reader)


class TestTask716MarqueeRemovalAndGpuSmoothnessHygiene(unittest.TestCase):
    def test_kinetic_marquee_removed_and_hero_h1_has_accessible_space(self):
        self.assertFalse(KINETIC_MARQUEE_FILE.exists())
        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        self.assertNotIn("KineticMarquee", home)
        self.assertNotIn("parseTechStack", home)
        self.assertIn('Portfolio{" "}', home)

    def test_three_canvas_gpu_fill_rate_caps_half_res_bloom_and_zero_packet_gc(self):
        content = THREE_CANVAS_FILE.read_text(encoding="utf-8")
        self.assertNotIn("Math.min(window.devicePixelRatio || 1, 2)", content)
        for needle in (
            "antialias: false",
            'powerPreference: "default"',
            "1.25",
            "composer.setPixelRatio(1)",
            "Math.floor(width / 2)",
            "bloomPass?.setSize(",
            "tmpPacketPos",
            "packet.curve.getPoint(t, tmpPacketPos)",
        ):
            self.assertIn(needle, content)

    def test_compositor_heavy_backdrop_blur_xl_eliminated_from_cards_and_panels(self):
        for path in (
            SPOTLIGHT_CARD_FILE,
            NAVBAR_FILE,
            HOME_PAGE_FILE,
            SKILL_GAP_MATCHER_FILE,
            BLUEPRINT_READER_FILE,
        ):
            self.assertNotIn(
                "backdrop-blur-xl",
                path.read_text(encoding="utf-8"),
                f"backdrop-blur-xl remains in {path}",
            )
        navbar = NAVBAR_FILE.read_text(encoding="utf-8")
        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        reader = BLUEPRINT_READER_FILE.read_text(encoding="utf-8")
        self.assertNotIn("backdrop-blur-[2px]", navbar)
        self.assertIn("backdrop-blur-md", navbar)
        self.assertNotIn("backdrop-blur-md", home)
        self.assertNotIn("backdrop-blur-md", reader)

    def test_magnetic_cursor_uses_on_demand_raf_cached_rect_and_no_backdrop_blur(self):
        cursor = MAGNETIC_CURSOR_FILE.read_text(encoding="utf-8")
        self.assertNotIn("backdrop-blur-md", cursor)
        for needle in (
            "bg-[#070b14]/92",
            "activeMagneticRect",
            "ensureAnimating",
            "< 0.15",
        ):
            self.assertIn(needle, cursor)

    def test_scroll_reveal_and_cards_avoid_transition_all_and_permanent_will_change(self):
        for path in (
            SCROLL_REVEAL_FILE,
            SPOTLIGHT_CARD_FILE,
            NAVBAR_FILE,
            HOME_PAGE_FILE,
        ):
            self.assertNotIn(
                "transition-all",
                path.read_text(encoding="utf-8"),
                f"transition-all remains in {path}",
            )
        reveal = SCROLL_REVEAL_FILE.read_text(encoding="utf-8")
        self.assertIn("transition-[opacity,transform]", reveal)
        self.assertIn("opacity-0 translate-y-3.5 will-change-[opacity,transform]", reveal)


INTRO_CURTAIN_FILE = WEB_SRC / "components" / "IntroCurtain.tsx"


class TestTask717OrbitalSplitCurtainIntroHygiene(unittest.TestCase):
    def test_intro_curtain_exists_and_mounted_once_in_root_layout(self):
        self.assertTrue(INTRO_CURTAIN_FILE.exists())
        layout = LAYOUT_FILE.read_text(encoding="utf-8")
        self.assertIn("IntroCurtain", layout)
        self.assertIn("<IntroCurtain", layout)
        home = HOME_PAGE_FILE.read_text(encoding="utf-8")
        self.assertNotIn("IntroCurtain", home)

    def test_intro_curtain_uses_composite_only_refs_and_zero_blur_or_scale_zero(self):
        self.assertTrue(INTRO_CURTAIN_FILE.exists())
        content = INTRO_CURTAIN_FILE.read_text(encoding="utf-8")
        for needle in (
            '"use client"',
            "counterRef",
            "seamRef",
            "textContent",
            "scaleX(",
            "13.75",
            "100.50",
            "JHUNT",
        ):
            self.assertIn(needle, content)
        for forbidden in ("backdrop-blur", "transition-all", "scale(0)", "scale-0"):
            self.assertNotIn(forbidden, content)

    def test_intro_curtain_dispatches_webgl_pulse_and_unmounts_cleanly(self):
        self.assertTrue(INTRO_CURTAIN_FILE.exists())
        content = INTRO_CURTAIN_FILE.read_text(encoding="utf-8")
        for needle in (
            "dispatchWebGLPulse",
            "intensity: 1.0",
            "return null",
            "cancelAnimationFrame",
            "clearTimeout",
            "pointer-events-none",
        ):
            self.assertIn(needle, content)

    def test_intro_curtain_supports_reduced_motion_escape_skip_and_print_hidden(self):
        self.assertTrue(INTRO_CURTAIN_FILE.exists())
        content = INTRO_CURTAIN_FILE.read_text(encoding="utf-8")
        for needle in (
            "prefers-reduced-motion: reduce",
            '"Escape"',
            "Skip",
            "min-h-[44px]",
            "z-[80]",
            "print:hidden",
        ):
            self.assertIn(needle, content)

    def test_globals_css_defines_studio_easing_split_curtain_and_reduced_motion_hide(self):
        css = GLOBALS_CSS_FILE.read_text(encoding="utf-8")
        for needle in (
            "--ease-out: cubic-bezier(0.23, 1, 0.32, 1);",
            "--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);",
            "translate3d(0, -102%, 0)",
            "translate3d(0, 102%, 0)",
        ):
            self.assertIn(needle, css)
        reduced_match = re.search(
            r"@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}",
            css,
        )
        self.assertIsNotNone(reduced_match, "Missing @media (prefers-reduced-motion: reduce) block")
        self.assertIn(".intro-curtain-root", reduced_match.group(1))
        print_match = re.search(
            r"@media\s+print\s*\{([\s\S]*)\}",
            css,
        )
        self.assertIsNotNone(print_match, "Missing @media print block")
        self.assertIn("[data-intro-curtain]", print_match.group(1))


if __name__ == "__main__":
    unittest.main()
