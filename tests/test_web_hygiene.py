import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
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


if __name__ == "__main__":
    unittest.main()
