#!/usr/bin/env python3
"""The files a release publishes, picked before they are attested, and checked again once uploaded.

  release_assets.py pick [folder]   the one package in the folder and the files beside it, as step
                                    outputs; fails with none, with two, or with a file missing
  release_assets.py match FILE...   reads the release as the API gives it on standard input and
                                    fails unless each file was uploaded with the same SHA-256
"""
import glob
import hashlib
import json
import os
import sys

BESIDE = (".manifest.json", ".cdx.json", ".sha256")


def sha256(path: str) -> str:
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def pick(folder: str) -> tuple[list[str], list[str]]:
    """The package and the files beside it, or why they cannot be published."""
    found = sorted(glob.glob(os.path.join(folder, "deck-shelves-v*.zip")))
    if len(found) != 1:
        return [], [f"expected one package, found {len(found)}: {', '.join(found) or 'none'}"]
    files = found + [found[0].removesuffix(".zip") + suffix for suffix in BESIDE]
    return files, [f"missing beside the package: {f}" for f in files if not os.path.isfile(f)]


def mismatches(release: dict, files: list[str]) -> list[str]:
    """Each file the release lacks, or holds with other bytes than the local one."""
    uploaded = {a.get("name"): a.get("digest") for a in release.get("assets", [])}
    names = {os.path.basename(f): f"sha256:{sha256(f)}" for f in files}
    return [f"{name} was not uploaded" for name in names if name not in uploaded] + [
        f"{name} was uploaded as {uploaded[name]}, not {digest}"
        for name, digest in names.items()
        if name in uploaded and uploaded[name] != digest
    ]


def outputs(files: list[str]) -> str:
    return f"package={files[0]}\nfiles<<FILES\n" + "\n".join(files) + "\nFILES\n"


def finish(errors: list[str], out: str = "") -> int:
    for error in errors:
        print(error, file=sys.stderr)
    if errors:
        return 1
    print(out, end="")
    return 0


def main(argv: list[str]) -> int:
    if argv[:1] == ["pick"]:
        files, errors = pick(argv[1] if len(argv) > 1 else ".")
        return finish(errors, "" if errors else outputs(files))
    if argv[:1] == ["match"] and len(argv) > 1:
        return finish(mismatches(json.load(sys.stdin), argv[1:]))
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
