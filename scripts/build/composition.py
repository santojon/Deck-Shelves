"""What the package is made of: where each of its files comes from, the packages the build took
code from, and the bill of materials that lists them.

A file comes from the repository (a path in the tree at the commit the package was built from) or
from the build (the bundle and the notices it writes). The core's backend and the data library's are
in the repository too, as copies of the ones in the installed packages: their files also name the
package, the version and the path inside it. The manifest says which for every file, with its
SHA-256.
"""
import base64
import hashlib
import json
import re
import subprocess
import uuid
from pathlib import Path
from typing import NamedTuple

CORE = "@deck-shelves/core"
# The core's own dependency, installed wherever the core's resolution finds it.
DATA = "@shelveslabs/data"
BUILT = ("dist/", "THIRD_PARTY_NOTICES")
BUILD = "pnpm run build"
LOCKED = re.compile(r"^  '?(?P<key>[^\s']+)'?:\n    resolution: \{integrity: (?P<integrity>[^,}\s]+)", re.M)
SPDX_ID = re.compile(r"^[A-Za-z0-9.+-]+$")


class Copy(NamedTuple):
    """A backend package the repository keeps a copy of: where the copy is, the npm package it
    comes from, and where that package keeps it."""

    folder: str
    package: str
    path: str


COPIES = (
    Copy("src/backend/deck_shelves_backend/", CORE, "backend/deck_shelves_backend/"),
    Copy("src/backend/shelveslabs_data/", DATA, "backend/shelveslabs_data/"),
)


class Origin(NamedTuple):
    source: str = ""
    # The package and the path inside it the repository's file is a copy of.
    package: str = ""
    path: str = ""
    built: bool = False


def origin_of(name: str) -> Origin:
    """Where the file at `name`, a path in the plugin's folder, comes from."""
    if name.startswith(BUILT):
        return Origin(built=True)
    copy = next((c for c in COPIES if name.startswith(c.folder)), None)
    if copy:
        return Origin(name, copy.package, copy.path + name[len(copy.folder):])
    return Origin(name)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def package_dir(root: Path, name: str) -> Path:
    """An installed package's folder: the plugin's own dependency, or one the core's resolution
    finds from the core's folder up."""
    core = (root / "node_modules" / CORE).resolve()
    if name == CORE:
        return core
    found = (folder / "node_modules" / name for folder in (core, *core.parents))
    return next((f.resolve() for f in found if f.is_dir()), root / "node_modules" / name)


def about(root: Path, name: str) -> dict:
    return json.loads((package_dir(root, name) / "package.json").read_text(encoding="utf-8"))


def core_version(root: Path) -> str:
    return about(root, CORE)["version"]


def files_under(folder: Path) -> dict[str, Path]:
    """The files under `folder` by their path in it, bytecode caches left out."""
    found = (p for p in folder.rglob("*") if p.is_file() and "__pycache__" not in p.parts)
    return {p.relative_to(folder).as_posix(): p for p in found}


def copy_problems(root: Path, copy: Copy) -> list[str]:
    """The repository's copy of a backend package against the installed package's: the same
    files, byte for byte."""
    ours, theirs = files_under(root / copy.folder), files_under(package_dir(root, copy.package) / copy.path)
    errors = [f"{copy.folder}{n} is missing" for n in sorted(theirs.keys() - ours.keys())]
    errors += [f"{copy.folder}{n} is not in {copy.package}" for n in sorted(ours.keys() - theirs.keys())]
    changed = [n for n in sorted(ours.keys() & theirs.keys()) if ours[n].read_bytes() != theirs[n].read_bytes()]
    return errors + [f"{copy.folder}{n} differs from {copy.package}'s" for n in changed]


def backend_copy_problems(root: Path) -> list[str]:
    return [problem for copy in COPIES for problem in copy_problems(root, copy)]


def integrities(lockfile: str) -> dict[str, str]:
    """Each registry package's integrity in the lockfile, by `name@version`."""
    return {m["key"]: m["integrity"] for m in LOCKED.finditer(lockfile)}


def packages_of(root: Path, bundled: list[dict]) -> list[dict]:
    """The packages the bundle and the backend copies come from, with the lockfile's integrity when
    the package came from the registry: a linked one has none."""
    copied = [about(root, name) for name in dict.fromkeys(c.package for c in COPIES)]
    found = {f"{p['name']}@{p['version']}": p for p in [*bundled, *copied]}
    locked = integrities((root / "pnpm-lock.yaml").read_text(encoding="utf-8"))
    return [
        {
            "name": p["name"],
            "version": p["version"],
            "license": p.get("license", ""),
            "integrity": locked.get(f"{p['name']}@{p['version']}"),
        }
        for _, p in sorted(found.items())
    ]


def git(root: Path, *args: str) -> str | None:
    try:
        done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=False)
    except OSError:
        return None
    return done.stdout if done.returncode == 0 else None


def changed_since_commit(root: Path, sources: list[str]) -> list[str]:
    """The repository files among `sources` whose bytes are not the commit's: new or changed. When
    their bytes cannot be hashed, none of them can be said to be the commit's."""
    hashed = git(root, "hash-object", "--", *sources)
    if hashed is None:
        return list(sources)
    committed = {}
    for line in (git(root, "ls-tree", "-r", "HEAD", "--", *sources) or "").splitlines():
        meta, _, path = line.partition("\t")
        committed[path] = meta.split()[-1]
    return [s for s, blob in zip(sources, hashed.split()) if committed.get(s) != blob]


def copy_of(root: Path, package: str, path: str) -> dict:
    """The file inside an installed package a file of the repository is a copy of."""
    found = package_dir(root, package) / path
    digest = sha256(found.read_bytes()) if found.is_file() else None
    return {"package": package, "version": about(root, package)["version"], "path": path, "sha256": digest}


def file_entry(root: Path, name: str, data: bytes) -> dict:
    origin = origin_of(name)
    entry = {"path": name, "sha256": sha256(data), "size": len(data)}
    if origin.built:
        return entry | {"built": True}
    if origin.package:
        return entry | {"source": origin.source, "copyOf": copy_of(root, origin.package, origin.path)}
    return entry | {"source": origin.source}


def manifest(root: Path, package: Path, files: dict[str, bytes], packages: list[dict]) -> dict:
    """The package's manifest: each file with its origin and SHA-256, and the packages."""
    entries = [file_entry(root, name, data) for name, data in sorted(files.items())]
    sources = [e["source"] for e in entries if "source" in e]
    commit = git(root, "rev-parse", "HEAD")
    return {
        "package": package.name,
        "sha256": sha256(package.read_bytes()),
        "commit": commit.strip() if commit else None,
        "changed": changed_since_commit(root, sources) if commit else sources,
        "build": BUILD,
        "packages": packages,
        "files": entries,
    }


def purl(name: str, version: str) -> str:
    return f"pkg:npm/{name.replace('@', '%40', 1)}@{version}"


def licenses(expression: str) -> dict:
    if not expression:
        return {}
    if SPDX_ID.match(expression):
        return {"licenses": [{"license": {"id": expression}}]}
    return {"licenses": [{"expression": expression}]}


def hashes(integrity: str | None) -> dict:
    """The lockfile's SHA-512 of the package's tarball, as CycloneDX writes a hash."""
    if not integrity or not integrity.startswith("sha512-"):
        return {}
    return {"hashes": [{"alg": "SHA-512", "content": base64.b64decode(integrity[7:]).hex()}]}


def component(p: dict) -> dict:
    scope, _, name = p["name"].rpartition("/")
    return {
        "type": "library",
        "bom-ref": purl(p["name"], p["version"]),
        **({"group": scope} if scope else {}),
        "name": name,
        "version": p["version"],
        "purl": purl(p["name"], p["version"]),
        **licenses(p["license"]),
        **hashes(p["integrity"]),
    }


def bill_of_materials(about: dict, made: dict) -> dict:
    """A CycloneDX document of the package (`about` is the plugin's package.json) and of the
    packages the manifest `made` lists. The same package gives the same document."""
    root = f"{about['name']}@{about['version']}"
    components = [component(p) for p in made["packages"]]
    return {
        "bomFormat": "CycloneDX",
        "specVersion": "1.6",
        "serialNumber": f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_OID, made['sha256'])}",
        "version": 1,
        "metadata": {
            "component": {
                "type": "application",
                "bom-ref": root,
                "name": about["name"],
                "version": about["version"],
                **licenses(about.get("license", "")),
                "hashes": [{"alg": "SHA-256", "content": made["sha256"]}],
            },
        },
        "components": components,
        "dependencies": [{"ref": root, "dependsOn": [c["bom-ref"] for c in components]}],
    }
