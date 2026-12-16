"""Pins delivery-doc status: internal notes stay out of the tree (issue #442)."""

import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
README = ROOT / "README.md"
DOCS_INDEX = ROOT / "docs" / "README.md"
TRACEABILITY = (
    ROOT
    / "docs"
    / "markdown"
    / "compliance"
    / "close-user-story-gaps-traceability.md"
)
DELETED = (
    ROOT / "docs" / "markdown" / "delivery" / "current-main.md",
    ROOT / "docs" / "markdown" / "audits" / "auditoria-estado-actual.md",
    ROOT
    / "docs"
    / "markdown"
    / "compliance"
    / "close-user-story-gaps-browser-evidence.md",
)
DELETED_NAMES = (
    "current-main.md",
    "auditoria-estado-actual.md",
    "close-user-story-gaps-browser-evidence.md",
)
# README must not describe the stale v1.1.1 / 9a12551 cut as current.
RELEASE_DOC_VERSIONS = {
    "current": "v1.1.3",
    "stale_release": "v1.1.1",
    "stale_cut": "9a12551",
}
_MARKDOWN_LINK = re.compile(r"\[[^\]]*\]\(([^)]+)\)")
_REQUIRED_TRACKED_MARKDOWN = (
    "README.md",
    "docs/README.md",
    "docs/markdown/compliance/close-user-story-gaps-traceability.md",
)


def _relative_markdown_target(href):
    target = href.strip()
    if target.startswith("<") and target.endswith(">"):
        target = target[1:-1].strip()
    lowered = target.lower()
    if lowered.startswith(("http://", "https://", "mailto:")):
        return None
    return target.split("#", 1)[0]


class DeliveryDocsStatusTest(unittest.TestCase):
    def test_internal_delivery_notes_are_not_in_the_tree(self):
        for path in DELETED:
            self.assertFalse(path.exists(), path)
        self.assertFalse((ROOT / "docs" / "markdown" / "delivery").exists())
        self.assertFalse((ROOT / "docs" / "markdown" / "audits").exists())

    def test_tracked_markdown_does_not_mention_deleted_notes(self):
        listed = subprocess.run(
            ["git", "ls-files", "*.md"],
            cwd=ROOT,
            check=True,
            capture_output=True,
            text=True,
        )
        paths = [line for line in listed.stdout.splitlines() if line]
        self.assertTrue(set(_REQUIRED_TRACKED_MARKDOWN) <= set(paths))
        for rel in paths:
            text = (ROOT / rel).read_text(encoding="utf-8")
            for name in DELETED_NAMES:
                self.assertNotIn(name, text, f"{rel} mentions {name}")

    def test_docs_index_relative_markdown_links_resolve(self):
        text = DOCS_INDEX.read_text(encoding="utf-8")
        checked = 0
        for href in _MARKDOWN_LINK.findall(text):
            target = _relative_markdown_target(href)
            if not target:
                continue
            resolved = (DOCS_INDEX.parent / target).resolve()
            self.assertTrue(resolved.exists(), href)
            checked += 1
        self.assertGreater(checked, 0)

    def test_readme_describes_current_version_not_the_stale_cut(self):
        text = README.read_text(encoding="utf-8")
        self.assertIn(RELEASE_DOC_VERSIONS["current"], text)
        self.assertNotIn(RELEASE_DOC_VERSIONS["stale_release"], text)
        self.assertNotIn(RELEASE_DOC_VERSIONS["stale_cut"], text)
        index = DOCS_INDEX.read_text(encoding="utf-8")
        self.assertIn(RELEASE_DOC_VERSIONS["current"], index)
        self.assertNotIn(RELEASE_DOC_VERSIONS["stale_cut"], index)

    def test_traceability_matrix_drops_personal_paths_and_approval_phrasing(self):
        text = TRACEABILITY.read_text(encoding="utf-8")
        self.assertNotIn("/home/", text)
        self.assertNotIn("user approved", text)
        self.assertNotIn("user-approved", text)
        self.assertNotIn("user authorization", text)
        self.assertIn("US #1", text)
        self.assertIn("| 35 |", text)

    def test_traceability_matrix_has_no_browser_evidence_ids(self):
        text = TRACEABILITY.read_text(encoding="utf-8")
        self.assertNotIn("BE-", text)

    def test_readme_separates_configured_from_verified_in_production(self):
        text = README.read_text(encoding="utf-8")
        start = text.index("## Producción con Docker Compose")
        end = text.index("## Desarrollo sin Compose")
        section = text[start:end]
        self.assertIn("Configurado en el repositorio vs. comprobado en producción", section)
        for control in ("TLS y reverse proxy", "Entrega real de correo", "Backups externos"):
            row = next((line for line in section.splitlines() if control in line), "")
            self.assertIn("No comprobado", row, control)


if __name__ == "__main__":
    unittest.main()
