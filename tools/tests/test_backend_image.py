"""Keep the backend image build independent of Maven wrapper downloads."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WRAPPER = ROOT / "backend/.mvn/wrapper/maven-wrapper.properties"


def find(pattern, text):
    match = re.search(pattern, text, re.M)
    if match is None:
        raise AssertionError(f"Pattern not found: {pattern}")
    return match


def build_stage():
    text = (ROOT / "backend/Dockerfile").read_text()
    start = find(r"^FROM .* AS build$", text)
    end = find(r"^FROM ", text[start.end():])
    return text[start.start():start.end() + end.start()]


class BackendImageTest(unittest.TestCase):
    def test_build_stage_uses_pinned_maven_matching_the_wrapper(self):
        wrapper = find(r"apache-maven/([0-9.]+)/", WRAPPER.read_text()).group(1)
        stage = build_stage()
        self.assertRegex(
            stage.splitlines()[0],
            rf"^FROM maven:{re.escape(wrapper)}-eclipse-temurin-17@sha256:[0-9a-f]{{64}} AS build$",
        )
        self.assertNotIn("mvnw", stage)
        self.assertNotIn("bootstrap-maven", stage)
        self.assertEqual(
            re.findall(r"^RUN mvn -B .*", stage, re.M),
            [
                "RUN mvn -B -DskipTests dependency:go-offline",
                "RUN mvn -B -DskipTests package \\",
            ],
        )

    def test_production_build_copies_only_build_inputs(self):
        self.assertEqual(
            re.findall(r"^COPY[ \t]+(.+)$", build_stage(), re.M | re.I),
            ["pom.xml ./", "src src"],
        )

    def test_dependency_resolution_is_separate_from_source_copy(self):
        stage = build_stage()
        self.assertLess(stage.index("COPY pom.xml ./"), stage.index("dependency:go-offline"))
        self.assertLess(stage.index("dependency:go-offline"), stage.index("COPY src src"))

    def test_last_stage_names_runtime_and_keeps_security_upgrades(self):
        runtime = (ROOT / "backend/Dockerfile").read_text().rsplit("\nFROM ", 1)[1]
        self.assertRegex(runtime.splitlines()[0], r"^\S+ AS runtime$")
        self.assertIn("apt-get update", runtime)
        self.assertIn("apt-get install --only-upgrade", runtime)
        self.assertIn("dpkg --compare-versions", runtime)

    def test_packaged_jar_is_handed_to_runtime(self):
        runtime = (ROOT / "backend/Dockerfile").read_text().rsplit("\nFROM ", 1)[1]
        self.assertIn("&& cp target/app.jar /workspace/app.jar\n", build_stage())
        self.assertIn("\nCOPY --from=build /workspace/app.jar /app/app.jar\n", runtime)
        self.assertIn('\nENTRYPOINT ["java", "-jar", "/app/app.jar"]\n', runtime)


if __name__ == "__main__":
    unittest.main()
