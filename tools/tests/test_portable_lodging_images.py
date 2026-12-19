import re
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SEED = ROOT / "backend/src/main/resources/db/dev/V1_9000__dev_demo_data.sql"
ASSETS = ROOT / "assets/canonical-lodging-images"
MANIFEST = ROOT / "assets/canonical-lodging-images.sha256"
URL = re.compile(r"http://localhost:8080/canonical-lodging-images/([^'\s]+\.jpg)")
LINE = re.compile(r"^([0-9a-f]{64})  (assets/canonical-lodging-images/\S+\.jpg)$")


class PortableLodgingImagesTest(unittest.TestCase):
    def seed_paths(self):
        return sorted(URL.findall(SEED.read_text(encoding="utf-8")))

    def test_seed_references_38_lodgings_with_5_images(self):
        paths = self.seed_paths()
        self.assertEqual(190, len(paths))
        self.assertEqual(190, len(set(paths)))
        counts = Counter(p.split("/")[0] for p in paths)
        self.assertEqual(38, len(counts))
        self.assertEqual({5}, set(counts.values()))

    def test_asset_tree_contains_exactly_the_seeded_images(self):
        expected = self.seed_paths()
        actual = sorted(
            p.relative_to(ASSETS).as_posix() for p in ASSETS.rglob("*") if p.is_file()
        )
        self.assertEqual(expected, actual)

    def test_manifest_lists_exactly_the_seeded_images(self):
        entries = []
        for line in MANIFEST.read_text(encoding="utf-8").splitlines():
            match = LINE.match(line)
            if match is None:
                self.fail(f"invalid manifest line: {line}")
            entries.append(match.group(2))
        expected = [f"assets/canonical-lodging-images/{p}" for p in self.seed_paths()]
        self.assertEqual(expected, sorted(entries))


if __name__ == "__main__":
    unittest.main()
