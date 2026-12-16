"""Pins delivery-doc status: internal notes stay out of the tree (issue #442)."""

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


class DeliveryDocsStatusTest(unittest.TestCase):
    def test_internal_delivery_notes_are_not_in_the_tree(self):
        for path in DELETED:
            self.assertFalse(path.exists(), path)
        self.assertFalse((ROOT / "docs" / "markdown" / "delivery").exists())
        self.assertFalse((ROOT / "docs" / "markdown" / "audits").exists())

    def test_remaining_indexes_do_not_link_deleted_notes(self):
        readme = README.read_text(encoding="utf-8")
        index = DOCS_INDEX.read_text(encoding="utf-8")
        matrix = TRACEABILITY.read_text(encoding="utf-8")
        for name in DELETED_NAMES:
            self.assertNotIn(name, readme, name)
            self.assertNotIn(name, index, name)
            self.assertNotIn(name, matrix, name)

    def test_readme_describes_current_version_not_the_stale_cut(self):
        text = README.read_text(encoding="utf-8")
        self.assertIn("v1.1.3", text)
        self.assertNotIn("v1.1.1", text)
        self.assertNotIn("9a12551", text)
        index = DOCS_INDEX.read_text(encoding="utf-8")
        self.assertIn("v1.1.3", index)
        self.assertNotIn("9a12551", index)

    def test_traceability_matrix_drops_personal_paths_and_approval_phrasing(self):
        text = TRACEABILITY.read_text(encoding="utf-8")
        self.assertNotIn("/home/", text)
        self.assertNotIn("user approved", text)
        self.assertNotIn("user-approved", text)
        self.assertNotIn("user authorization", text)
        self.assertIn("US #1", text)
        self.assertIn("| 35 |", text)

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
