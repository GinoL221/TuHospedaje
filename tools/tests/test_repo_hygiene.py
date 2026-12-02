"""Validate repository hygiene and .gitignore rules using git check-ignore."""

import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GITIGNORE = ROOT / ".gitignore"


def _require_match(pattern: re.Pattern[str], text: str, message: str) -> re.Match[str]:
    match = pattern.search(text)
    if match is None:
        raise AssertionError(message)
    return match


class RepoHygieneTest(unittest.TestCase):

    def is_ignored(self, path: str) -> bool:
        result = subprocess.run(
            ["git", "check-ignore", "-q", path],
            cwd=ROOT,
            capture_output=True,
        )
        return result.returncode == 0

    def test_local_worktrees_and_backups_are_ignored_by_gitignore_itself(self):
        # git check-ignore also honours .git/info/exclude, which is local to one clone,
        # so the committed .gitignore must list these paths on its own.
        lines = {line.strip() for line in GITIGNORE.read_text(encoding="utf-8").splitlines()}
        self.assertIn("/.worktrees/", lines)
        self.assertIn("/backups/", lines)

    def test_root_ai_tooling_files_are_ignored_and_not_tracked(self):
        files = ("AGENTS.md", ".pi-lens.json", "mcp.example.json", "opencode.example.json")
        lines = {line.strip() for line in GITIGNORE.read_text(encoding="utf-8").splitlines()}
        for name in files:
            self.assertIn(f"/{name}", lines, f"/{name} must be listed in .gitignore")
            self.assertTrue(self.is_ignored(name), f"{name} must be ignored")
        tracked = subprocess.run(
            ["git", "ls-files", "--", *files],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.assertEqual(tracked, "", "root AI tooling files must not be tracked")

    def test_odd_tracking_is_ignored_and_not_tracked(self):
        self.assertTrue(self.is_ignored("odd/tasks/example.md"), "odd/ must be ignored")
        tracked = subprocess.run(
            ["git", "ls-files", "--", "odd"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.assertEqual(tracked, "", "odd/ files must not be tracked")

    def test_logbook_does_not_cite_odd_files(self):
        logbook = (ROOT / "docs/markdown/bitacora-del-proyecto.md").read_text(encoding="utf-8")
        self.assertFalse("odd/" in logbook, "the deliverable logbook must not cite odd/ files")

    def test_env_files_are_ignored_while_examples_remain_tracked(self):
        self.assertTrue(self.is_ignored(".env"), ".env must be ignored")
        self.assertFalse(self.is_ignored(".env.example"), ".env.example must not be ignored")
        self.assertTrue(self.is_ignored("deploy/arbitrary.env"), "deploy/*.env must be ignored")
        self.assertFalse(self.is_ignored("deploy/arbitrary.env.example"), "deploy/*.env.example must not be ignored")

    def test_coverage_and_report_artifacts_are_ignored(self):
        self.assertTrue(self.is_ignored("coverage/lcov.info"), "coverage/ must be ignored")
        self.assertTrue(self.is_ignored("playwright-report/index.html"), "playwright-report/ must be ignored")
        self.assertTrue(self.is_ignored("e2e/playwright-report/index.html"), "e2e/playwright-report/ must be ignored")

    def test_project_versions_are_aligned_to_release(self):
        expected = "1.1.1"

        # backend pom.xml (the release manifest)
        pom = (ROOT / "backend/pom.xml").read_text(encoding="utf-8")
        pom_match = _require_match(
            re.compile(r"<artifactId>backend</artifactId>\s*<version>([^<]+)</version>"),
            pom,
            "backend/pom.xml must declare the project version after the backend artifactId",
        )
        pom_version = pom_match.group(1)

        # frontend package.json
        frontend_pkg = json.loads((ROOT / "frontend/package.json").read_text(encoding="utf-8"))
        self.assertEqual(frontend_pkg.get("version"), pom_version)

        # e2e package.json
        e2e_pkg = json.loads((ROOT / "e2e/package.json").read_text(encoding="utf-8"))
        self.assertEqual(e2e_pkg.get("version"), pom_version)

        # OpenApiConfig must read the version from the Spring property, not a Java literal
        openapi = (ROOT / "backend/src/main/java/com/tuhospedaje/openapi/OpenApiConfig.java").read_text(encoding="utf-8")
        self.assertNotIn('.version("', openapi, "OpenApiConfig must not hardcode the release version in Java")
        self.assertIn("${app.api-version", openapi, "OpenApiConfig must read the version from the app.api-version property")

        # application.properties carries the release version; it must match the pom
        props = (ROOT / "backend/src/main/resources/application.properties").read_text(encoding="utf-8")
        props_match = _require_match(
            re.compile(r"^app\.api-version=(.+)$", re.MULTILINE),
            props,
            "application.properties must define app.api-version",
        )
        self.assertEqual(props_match.group(1).strip(), pom_version,
                         "app.api-version in application.properties must match the version in backend/pom.xml")

        # the test tree REPLACES application.properties on the test classpath, so it must
        # carry the same version — otherwise every @SpringBootTest publishes a stale one
        test_props = (ROOT / "backend/src/test/resources/application.properties").read_text(encoding="utf-8")
        test_props_match = _require_match(
            re.compile(r"^app\.api-version=(.+)$", re.MULTILINE),
            test_props,
            "backend/src/test/resources/application.properties must define app.api-version",
        )
        self.assertEqual(test_props_match.group(1).strip(), pom_version,
                         "app.api-version in the test tree must match the version in backend/pom.xml")

        # guard against the expected release drifting silently
        self.assertEqual(pom_version, expected)


if __name__ == "__main__":
    unittest.main()
