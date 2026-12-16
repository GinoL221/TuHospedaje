"""Shell scripts must keep LF line endings on every checkout, including Windows.

Git for Windows defaults to core.autocrlf=true, which turns LF into CRLF on
checkout unless .gitattributes pins the file to eol=lf. A CRLF shell script
fails before doing any work ("set: pipefail: invalid option name", or the
container entrypoint reported as "not found"), so a reviewer cloning on
Windows could not get past ./scripts/dev-setup.sh or start the backend.
"""

import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SHELL_INTERPRETERS = {"sh", "bash"}


def _tracked_files() -> list[str]:
    result = subprocess.run(
        ["git", "ls-files", "-z"],
        cwd=ROOT,
        capture_output=True,
        check=True,
    )
    return [name for name in result.stdout.decode("utf-8").split("\0") if name]


def _is_shell_script(path: str) -> bool:
    if path.endswith(".sh"):
        return True
    file = ROOT / path
    if not file.is_file():
        return False
    with file.open("rb") as handle:
        first_line = handle.readline(256)
    if not first_line.startswith(b"#!"):
        return False
    words = first_line[2:].decode("utf-8", errors="replace").split()
    if not words:
        return False
    interpreter = Path(words[0]).name
    if interpreter == "env" and len(words) > 1:
        interpreter = words[1]
    return interpreter in SHELL_INTERPRETERS


def _eol_attribute(paths: list[str]) -> dict[str, str]:
    result = subprocess.run(
        ["git", "check-attr", "-z", "eol", "--", *paths],
        cwd=ROOT,
        capture_output=True,
        check=True,
    )
    fields = result.stdout.decode("utf-8").split("\0")
    return {fields[i]: fields[i + 2] for i in range(0, len(fields) - 2, 3)}


class LineEndingsTest(unittest.TestCase):

    def test_known_entrypoints_are_detected_as_shell_scripts(self):
        scripts = {path for path in _tracked_files() if _is_shell_script(path)}
        for path in (
            "scripts/dev-setup.sh",
            "backend/docker/dev-entrypoint.sh",
            "backend/docker/seed-entrypoint.sh",
            "backend/mvnw",
            "scripts/safetyunit",
        ):
            self.assertIn(path, scripts)

    def test_every_tracked_shell_script_is_pinned_to_lf(self):
        scripts = sorted(path for path in _tracked_files() if _is_shell_script(path))
        attributes = _eol_attribute(scripts)
        not_lf = [path for path in scripts if attributes.get(path) != "lf"]
        self.assertEqual(
            not_lf,
            [],
            "these shell scripts would be checked out with CRLF on Windows; "
            "pin them to eol=lf in .gitattributes",
        )


if __name__ == "__main__":
    unittest.main()
