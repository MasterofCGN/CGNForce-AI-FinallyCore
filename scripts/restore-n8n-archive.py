#!/usr/bin/env python3
"""Safely replace an n8n data directory from a trusted backup archive."""

from __future__ import annotations

import shutil
import stat
import sys
import tarfile
from pathlib import Path, PurePosixPath


def _validated_members(archive: tarfile.TarFile) -> list[tarfile.TarInfo]:
    members = archive.getmembers()
    if not members:
        raise ValueError("n8n backup archive is empty")
    for member in members:
        name = member.name
        path = PurePosixPath(name)
        if not name or "\x00" in name or "\\" in name or path.is_absolute():
            raise ValueError(f"unsafe archive path: {name!r}")
        if any(part in ("", ".", "..") for part in path.parts):
            raise ValueError(f"unsafe archive path: {name!r}")
        if not (member.isdir() or member.isreg()):
            raise ValueError(f"unsupported archive entry type: {name!r}")
        if member.size < 0:
            raise ValueError(f"invalid archive entry size: {name!r}")
    return members


def restore_archive(archive_path: Path, target: Path) -> int:
    target.mkdir(parents=True, exist_ok=True)
    resolved_target = target.resolve(strict=True)
    with tarfile.open(archive_path, mode="r:gz") as archive:
        members = _validated_members(archive)
        for child in resolved_target.iterdir():
            if child.is_dir() and not child.is_symlink():
                shutil.rmtree(child)
            else:
                child.unlink()

        extracted = 0
        for member in members:
            relative = PurePosixPath(member.name)
            destination = resolved_target.joinpath(*relative.parts)
            parent = destination.parent
            parent.mkdir(parents=True, exist_ok=True)
            if not destination.resolve(strict=False).is_relative_to(resolved_target):
                raise ValueError(f"archive path escapes target: {member.name!r}")
            if member.isdir():
                destination.mkdir(exist_ok=True)
                destination.chmod(stat.S_IMODE(member.mode) & 0o777)
                continue
            source = archive.extractfile(member)
            if source is None:
                raise ValueError(f"archive file has no content: {member.name!r}")
            with source, destination.open("xb") as output:
                shutil.copyfileobj(source, output)
            destination.chmod(stat.S_IMODE(member.mode) & 0o777)
            extracted += 1
    if extracted == 0:
        raise ValueError("n8n backup archive contains no regular files")
    return extracted


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        raise SystemExit("usage: restore-n8n-archive.py ARCHIVE TARGET_DIRECTORY")
    count = restore_archive(Path(argv[1]), Path(argv[2]))
    print(f"Restored {count} regular n8n data file(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
