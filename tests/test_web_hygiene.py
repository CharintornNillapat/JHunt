import json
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


if __name__ == "__main__":
    unittest.main()
