import io
import os
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from restore_n8n_archive import restore_archive, validate_archive


class RestoreN8nArchiveTests(unittest.TestCase):
    def make_archive(self, path: Path, entries: list[tuple[str, bytes, str]]) -> None:
        with tarfile.open(path, "w:gz") as archive:
            for name, content, kind in entries:
                info = tarfile.TarInfo(name)
                if kind == "directory":
                    info.type = tarfile.DIRTYPE
                    info.mode = 0o750
                    archive.addfile(info)
                elif kind == "symlink":
                    info.type = tarfile.SYMTYPE
                    info.linkname = "../../outside"
                    archive.addfile(info)
                else:
                    info.size = len(content)
                    info.mode = 0o640
                    archive.addfile(info, io.BytesIO(content))

    def test_restores_regular_files_and_replaces_existing_data(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "backup.tar.gz"
            target = root / "data"
            target.mkdir()
            (target / "stale.txt").write_text("stale", encoding="utf-8")
            self.make_archive(archive, [("config", b"n8n-config", "file"), ("binaryData", b"payload", "file")])
            self.assertEqual(restore_archive(archive, target, (os.getuid(), os.getgid())), 2)
            self.assertFalse((target / "stale.txt").exists())
            self.assertEqual((target / "config").read_bytes(), b"n8n-config")
            self.assertEqual((target / "binaryData").read_bytes(), b"payload")

    def test_rejects_parent_traversal_before_clearing_existing_data(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "malicious.tar.gz"
            target = root / "data"
            target.mkdir()
            existing = target / "keep.txt"
            existing.write_text("keep", encoding="utf-8")
            self.make_archive(archive, [("../outside.txt", b"bad", "file")])
            with self.assertRaises(ValueError):
                restore_archive(archive, target, (os.getuid(), os.getgid()))
            self.assertEqual(existing.read_text(encoding="utf-8"), "keep")
            self.assertFalse((root / "outside.txt").exists())

    def test_rejects_absolute_paths(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "absolute.tar.gz"
            self.make_archive(archive, [("/tmp/outside.txt", b"bad", "file")])
            with self.assertRaises(ValueError):
                validate_archive(archive)

    def test_rejects_symlinks(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "symlink.tar.gz"
            self.make_archive(archive, [("escape", b"", "symlink")])
            with self.assertRaises(ValueError):
                validate_archive(archive)

    def test_rejects_duplicate_archive_paths(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "duplicate.tar.gz"
            self.make_archive(archive, [("config", b"first", "file"), ("config", b"second", "file")])
            with self.assertRaises(ValueError):
                validate_archive(archive)

    def test_rejects_file_used_as_parent_directory(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "conflict.tar.gz"
            self.make_archive(archive, [("config", b"file", "file"), ("config/settings", b"nested", "file")])
            with self.assertRaises(ValueError):
                validate_archive(archive)


if __name__ == "__main__":
    unittest.main()
