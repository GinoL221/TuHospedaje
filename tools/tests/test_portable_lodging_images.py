import json
import os
import re
import subprocess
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

    def compose(self, files, extra_env=None):
        env = {
            "PATH": os.environ["PATH"], "HOME": os.environ["HOME"],
            "COMPOSE_DISABLE_ENV_FILE": "1",
            "DEV_DB_NAME": "db", "DEV_DB_USERNAME": "u", "DEV_DB_PASSWORD": "fictional-pw",
            "DEV_DB_ROOT_PASSWORD": "fictional-root",
            "DEV_JWT_SECRET": "x" * 48, "DEV_SESSION_REFRESH_KEY": "y" * 48,
            "LOCAL_DB_PASSWORD": "fictional-db", "LOCAL_DB_ROOT_PASSWORD": "fictional-root",
            "LOCAL_JWT_SECRET": "fictional-jwt", "LOCAL_SESSION_REFRESH_KEY": "fictional-refresh",
            **(extra_env or {}),
        }
        cmd = ["docker", "compose", "--env-file", "/dev/null"]
        for f in files:
            cmd += ["-f", str(ROOT / f)]
        result = subprocess.run(cmd + ["config", "--format", "json"], cwd=ROOT, env=env,
                                capture_output=True, text=True, timeout=20)
        self.assertEqual(0, result.returncode, result.stderr)
        return json.loads(result.stdout)["services"]["backend"]

    def asset_mounts(self, backend):
        return [m for m in backend["volumes"] if m["target"] == "/canonical-assets"]

    def test_seeded_compose_mounts_bundled_assets_read_only_by_default(self):
        backend = self.compose(["compose.yaml", "compose.dev.yaml", "compose.dev-seed.yaml"])
        mounts = self.asset_mounts(backend)
        self.assertEqual(1, len(mounts))
        self.assertEqual(ASSETS, Path(mounts[0]["source"]))
        self.assertTrue(mounts[0]["read_only"])
        self.assertEqual("/canonical-assets", backend["environment"]["TUHOSPEDAJE_CANONICAL_ASSETS_ROOT"])

    def test_explicit_assets_overlay_overrides_bundled_default(self):
        backend = self.compose(
            ["compose.yaml", "compose.dev.yaml", "compose.dev-seed.yaml", "compose.dev-assets.yaml"],
            {"CANONICAL_ASSETS_HOST_DIR": "/opt/fictional-assets"})
        mounts = self.asset_mounts(backend)
        self.assertEqual(1, len(mounts))
        self.assertEqual("/opt/fictional-assets", mounts[0]["source"])
        self.assertTrue(mounts[0]["read_only"])

    def test_local_compose_defaults_to_bundled_masters_only(self):
        backend = self.compose(["compose.local.yaml"])
        mounts = [m for m in backend["volumes"] if m["target"].startswith("/canonical/")]
        self.assertEqual(38, len(mounts))
        for m in mounts:
            self.assertTrue(m["target"].endswith("/masters"))
            self.assertTrue(m["read_only"])
            self.assertEqual(ASSETS / m["target"].removeprefix("/canonical/"), Path(m["source"]))

    def test_local_compose_external_override_still_applies(self):
        backend = self.compose(["compose.local.yaml"], {"CANONICAL_ASSETS_HOST_DIR": "/opt/fictional-assets"})
        mounts = [m for m in backend["volumes"] if m["target"].startswith("/canonical/")]
        self.assertEqual(38, len(mounts))
        self.assertTrue(all(m["source"].startswith("/opt/fictional-assets/") for m in mounts))

    def test_local_env_example_has_no_machine_specific_path(self):
        text = (ROOT / "deploy/local.env.example").read_text(encoding="utf-8")
        self.assertNotIn("/home/", text)
        self.assertNotRegex(text, r"(?m)^CANONICAL_ASSETS_HOST_DIR=.+")

    def test_standalone_backend_root_has_no_relative_or_machine_default(self):
        props = (ROOT / "backend/src/main/resources/application.properties").read_text(encoding="utf-8")
        match = re.search(r"(?m)^tuhospedaje\.canonical-assets\.root=(.*)$", props)
        self.assertIsNotNone(match)
        value = match.group(1)
        # The override variable stays; the bundled default is discovered in Java, not hardcoded
        # as a relative "../" path (rejected by servlet Path conversion) or a workstation path.
        self.assertIn("TUHOSPEDAJE_CANONICAL_ASSETS_ROOT", value)
        self.assertNotIn("..", value)
        self.assertNotIn("/home/", props)
        self.assertNotIn("TuHospedajeAssets", props)


if __name__ == "__main__":
    unittest.main()
