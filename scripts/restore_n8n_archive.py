#!/usr/bin/env python3
"""Safely validate and replace an n8n data directory from a tar.gz backup."""

from __future__ import annotations

import os
import shutil
import stat
import sys
import tarfile
from pathlib import Path, PurePosixPath


def validate_archive(archive_path: Path) -> list[tarfile.TarInfo]:
    with tarfile.open(archive_path, mode="r:gz") as archive:
        members = archive.getmembers()
    if not members:
        raise ValueError("n8n backup archive is empty")
    seen: dict[str, bool] = {}
    for member in members:
        name = member.name
        path = PurePosixPath(name)
        if not name or "\\x00" in name or "\\\\" in name or path.is_absolute():
            raise ValueError(f"unsafe archive path: {name!r}")
        if ".." in path.parts:
            raise ValueError(f"unsafe archive path: {name!r}")
        if not (member.isdir() or member.isreg()):
            raise ValueError(f"unsupported archive entry type: {name!r}")
        if member.size < 0:
            raise ValueError(f"invalid archive entry size: {name!r}")
        if not path.parts and not member.isdir():
            raise ValueError(f"archive root must be a directory: {name!r}")
        if path.parts and ":" in path.parts[0]:
            raise ValueError(f"unsafe archive drive path: {name!r}")
        normalized = PurePosixPath(*path.parts).as_posix() if path.parts else "."
        if normalized in seen:
            raise ValueError(f"duplicate archive path: {name!r}")
        for parent in PurePosixPath(normalized).parents:
            parent_name = parent.as_posix()
            if parent_name in seen and not seen[parent_name]:
                raise ValueError(f"archive file is used as a parent directory: {parent_name!r}")
        if not member.isdir() and any(
            existing.startswith(normalized.rstrip("/") + "/") for existing in seen
        ):
            raise ValueError(f"archive file conflicts with an existing child: {name!r}")
        seen[normalized] = member.isdir()
    if not any(member.isreg() for member in members):
        raise ValueError("n8n backup archive contains no regular files")
    return members


def restore_archive(archive_path: Path, target: Path, owner: tuple[int, int]) -> int:
    members = validate_archive(archive_path)
    target.mkdir(parents=True, exist_ok=True)
    resolved_target = target.resolve(strict=True)
    with tarfile.open(archive_path, mode="r:gz") as archive:
        for child in resolved_target.iterdir():
            if child.is_dir() and not child.is_symlink():
                shutil.rmtree(child)
            else:
                child.unlink()

        extracted = 0
        for member in members:
            relative = PurePosixPath(member.name)
            destination = resolved_target.joinpath(*relative.parts)
            destination.parent.mkdir(parents=True, exist_ok=True)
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
    for directory, child_dirs, child_files in os.walk(resolved_target, topdown=False):
        for child_name in child_files + child_dirs:
            os.chown(Path(directory) / child_name, owner[0], owner[1], follow_symlinks=False)
    os.chown(resolved_target, owner[0], owner[1], follow_symlinks=False)
    return extracted


def main(argv: list[str]) -> int:
    if len(argv) == 3 and argv[1] == "--validate-only":
        members = validate_archive(Path(argv[2]))
        print(f"Validated {len(members)} n8n archive entry(s).")
        return 0
    if len(argv) != 6 or argv[1] != "--owner":
        raise SystemExit("usage: restore-n8n-archive.py [--validate-only ARCHIVE | --owner UID GID ARCHIVE TARGET_DIRECTORY]")
    try:
        owner = (int(argv[2]), int(argv[3]))
        if min(owner) < 0:
            raise ValueError("owner IDs must be non-negative")
    except ValueError as error:
        raise SystemExit(f"invalid n8n container owner: {error}") from error
    count = restore_archive(Path(argv[4]), Path(argv[5]), owner)
    print(f"Restored {count} regular n8n data file(s) with owner {owner[0]}:{owner[1]}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
