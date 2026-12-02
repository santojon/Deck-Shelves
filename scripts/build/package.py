#!/usr/bin/env python3
"""Packs the production build into the installable zip, writes what it is made of beside it, and
checks both, a scan for anything shaped like a secret or personal data among them.

The root files, dist/, the backend and the contents of defaults/ at the plugin root, each Python
file at its path in the tree (src/backend/), where the store's packer takes py_modules/ from the
build instead. Beside the zip go its manifest (where each file comes from), its bill of materials
(CycloneDX) and their SHA-256 sums.

  package.py                 build the zip from an existing `pnpm run build`
  package.py --verify [zip]  only check a zip, and against its manifest when one is beside it; add
                             --store for one made by the store's packer, which leaves main.py
                             non-executable and the backend in py_modules/
  package.py --store         check the build as the store packs it, beside the zip made here
  package.py --backend       check that the repository's copies of the core's backend and the
                             data library's are the installed packages', byte for byte
  package.py --test          build a test zip beside the release one: the same files, its
                             package.json at the version with `-test.<UTC time>` after it, which
                             the loader and the logs show
"""
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import composition

ROOT = Path(__file__).resolve().parents[2]
PKG = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
SLUG, VERSION = PKG["name"], PKG["version"]
ZIP = ROOT / f"{SLUG}-v{VERSION}.zip"
# A test build's version: the release's, then when it was built.
TEST_VERSION = re.compile(re.escape(VERSION) + r"-test\.\d{8}T\d{4}Z")
ROOT_FILES = ["LICENSE", "README.md", "main.py", "package.json", "plugin.json"]
REQUIRED = ROOT_FILES + ["dist/index.js", "NOTICE.md", "THIRD_PARTY_NOTICES", "assets/tab-icon.svg"]
BACKEND = [
    "paths.py", "secure_http.py", "release_download.py", "tab_settings.py", "steam_session.py",
    "plugin_host.py", "loader_place.py", "edition_methods.py", "deck_shelves_backend/__init__.py",
    "deck_shelves_backend/methods.py", "deck_shelves_backend/sanitizer/settings-fields.json",
    "shelveslabs_data/__init__.py", "shelveslabs_data/methods.py",
]
# Where the backend sits in the store's layout, and in ours: its path in the tree.
STORE_BACKEND, OUR_BACKEND = "py_modules/", "src/backend/"
BINARIES = (b"\x7fELF", b"MZ", b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe")
# What must never ship: a credential's shape (a private key, a code host's or the registry's token, a
# cloud key, a chat token, the device's sudo password, a session's JWT) and personal data (a home folder on
# the machine that built it, a LAN address, a personal e-mail), and files that carry keys. Each credential's
# shape is put together from two parts, so this file holds none whole for a scan of the repository to stop at.
CREDENTIALS = [
    "-----BEGIN [A-Z ]*PRIVATE" + " KEY-----",
    "gh[pousr]" + "_[A-Za-z0-9]{30,}",
    "github" + "_pat_[A-Za-z0-9_]{30,}",
    "npm" + "_[A-Za-z0-9]{30,}",
    "AKI" + "A[0-9A-Z]{16}",
    "xox" + "[baprs]-[A-Za-z0-9-]{10,}",
    "DECK_SUDO" + "_PASS=[^.<\\s\"$]",
    "eyJ[A-Za-z0-9_-]{10,}" + r"\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}",
]
PERSONAL = [r"/Users/[A-Za-z0-9_-]+/", r"192\.168\.[0-9]+\.[0-9]+", r"[A-Za-z0-9._%+-]+@(?:gmail|hotmail|outlook|yahoo|icloud)\.com"]
LEAKS = re.compile("|".join(CREDENTIALS + PERSONAL).encode())
KEY_FILES = re.compile(r"(^|/)\.env[^/]*$|\.(pem|key)$")
# Starts the package's backend in a process of its own, under a stand-in loader, and prints the
# core it runs.
# A stand-in loader: its logger, and a settings folder in the scratch folder.
START = """
import asyncio, logging, os, sys, types
sys.path.insert(0, sys.argv[1])
os.environ.pop("DECKY_PLUGIN_SETTINGS_DIR", None)
decky = sys.modules["decky"] = types.ModuleType("decky")
decky.logger = logging.getLogger("decky")
decky.DECKY_PLUGIN_SETTINGS_DIR = os.path.join(sys.argv[2], "settings")
import main
print(asyncio.run(main.Plugin().core_version()))
"""


def beside(zip_path: Path, suffix: str) -> Path:
    return zip_path.with_name(zip_path.name.removesuffix(".zip") + suffix)


def build_problem() -> str:
    dist = ROOT / "dist"
    problems = {
        "dist/index.js is missing": not (dist / "index.js").is_file(),
        "dist/ is a development build": any(dist.rglob("*.map")),
        "py_modules/ is missing": not (ROOT / "py_modules").is_dir(),
        "defaults/ is missing": not (ROOT / "defaults").is_dir(),
        "py_modules/ holds no core backend": not (ROOT / "py_modules" / "deck_shelves_backend" / "methods.py").is_file(),
        "the build left no list of its packages": not (ROOT / "build" / "bundle-packages.json").is_file(),
    }
    return next((problem for problem, found in problems.items() if found), "")


def files_in(folder: Path, under: Path) -> list[tuple[str, Path]]:
    found = sorted(p for p in folder.rglob("*") if p.is_file() and "__pycache__" not in p.parts)
    return [(p.relative_to(under).as_posix(), p) for p in found]


def entries(store: bool) -> list[tuple[str, Path]]:
    """What the store's packer takes from the build, by its path in the plugin's folder; ours takes
    the backend the build copied into py_modules/ at its path in the tree."""
    backend = STORE_BACKEND if store else OUR_BACKEND
    out = [(f, ROOT / f) for f in ROOT_FILES]
    out += [(p.name, p) for p in sorted(ROOT.glob("*.py")) if p.name != "main.py"]
    out += files_in(ROOT / "dist", ROOT)
    out += [(backend + name, path) for name, path in files_in(ROOT / "py_modules", ROOT / "py_modules")]
    return out + files_in(ROOT / "defaults", ROOT / "defaults")


def stamped(version: str) -> bytes:
    """The repository's package.json at another version, the rest byte for byte."""
    package = (ROOT / "package.json").read_bytes()
    return package.replace(f'"version": "{VERSION}"'.encode(), f'"version": "{version}"'.encode(), 1)


def write_zip(target: Path, store: bool, version: str = VERSION) -> None:
    target.unlink(missing_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for name, path in entries(store):
            info = zipfile.ZipInfo(f"{SLUG}/{name}")
            info.external_attr = (0o644 if store or name != "main.py" else 0o755) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, stamped(version) if name == "package.json" else path.read_bytes())


def contents(zf: zipfile.ZipFile) -> dict[str, bytes]:
    """The zip's files by their path in the plugin's folder."""
    return {n.split("/", 1)[1]: zf.read(n) for n in zf.namelist() if "/" in n and not n.endswith("/")}


def write_release_files(zip_path: Path) -> None:
    """The manifest, the bill of materials and the sums of the three, beside the zip."""
    bundled = json.loads((ROOT / "build" / "bundle-packages.json").read_text(encoding="utf-8"))
    with zipfile.ZipFile(zip_path) as zf:
        files = contents(zf)
    made = composition.manifest(ROOT, zip_path, files, composition.packages_of(ROOT, bundled))
    made["files"] = [as_stamped(entry, files) for entry in made["files"]]
    written = {".manifest.json": made, ".cdx.json": composition.bill_of_materials(PKG, made)}
    for suffix, document in written.items():
        beside(zip_path, suffix).write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
    sums = [zip_path] + [beside(zip_path, suffix) for suffix in written]
    lines = [f"{composition.sha256(p.read_bytes())}  {p.name}\n" for p in sums]
    beside(zip_path, ".sha256").write_text("".join(lines), encoding="utf-8")


def as_stamped(entry: dict, files: dict[str, bytes]) -> dict:
    """A test build's package.json is the repository's at its own version, not a copy of it."""
    if entry["path"] != "package.json" or files["package.json"] == stamped(VERSION):
        return entry
    return {key: value for key, value in entry.items() if key != "source"} | {"stampedFrom": "package.json"}


def package_problems(package: bytes | None) -> list[str]:
    """package.json is the repository's, or the same at a test build's version."""
    if package is None or package == stamped(VERSION):
        return []
    version = TEST_VERSION.search(package.decode("utf-8", "replace"))
    same = version is not None and package == stamped(version.group())
    return [] if same else ["package.json differs from the repo"]


def layout_problems(names: list[str]) -> list[str]:
    tops = {n.split("/", 1)[0] for n in names}
    errors = [] if len(tops) == 1 else [f"the package has {len(tops)} top folders"]
    unsafe = [n for n in names if n.startswith("/") or ".." in n.split("/") or "\\" in n]
    return errors + [f"unsafe path {n}" for n in unsafe]


def links_in(zf: zipfile.ZipFile) -> list[str]:
    return [f"{i.filename} is a link" for i in zf.infolist() if (i.external_attr >> 16) & 0o170000 == 0o120000]


def check_manifest(zf: zipfile.ZipFile, top: str, names: set) -> list[str]:
    try:
        plugin = json.loads(zf.read(f"{top}/plugin.json"))
    except Exception as e:  # noqa: BLE001 - report any malformed json
        return [f"plugin.json parse error: {e}"]
    errors = []
    flags = plugin.get("flags")
    if not isinstance(flags, list) or "debug" in flags:
        errors.append("plugin.json flags must be an array without 'debug'")
    icon = plugin.get("icon")
    if not icon or f"{top}/{icon}" not in names:
        errors.append(f"plugin.json icon '{icon}' is not in the package")
    return errors


def main_problems(zf: zipfile.ZipFile, top: str, store: bool) -> list[str]:
    main = f"{top}/main.py"
    if store or main not in zf.namelist():
        return []
    return [] if (zf.getinfo(main).external_attr >> 16) & 0o111 else ["main.py is not executable"]


def file_problems(files: dict[str, bytes], store: bool = False) -> list[str]:
    backend = STORE_BACKEND if store else OUR_BACKEND
    required = REQUIRED + [backend + name for name in BACKEND]
    errors = [f"missing {rel}" for rel in required if rel not in files]
    if any(n.endswith(".map") for n in files):
        errors.append("the package carries sourcemaps (development build)")
    errors += [f"{n} is an executable binary" for n, data in files.items() if data.startswith(BINARIES)]
    return errors + package_problems(files.get("package.json"))


def leak_problems(files: dict[str, bytes]) -> list[str]:
    """Each file that holds a credential's shape or personal data, or that is a key file."""
    leaking = [n for n, data in files.items() if LEAKS.search(data)]
    errors = [f"{n} holds what looks like a secret or personal data" for n in leaking]
    return errors + [f"{n} is a file that carries keys" for n in files if KEY_FILES.search(n)]


def manifest_beside(zip_path: Path) -> dict | None:
    made_path = beside(zip_path, ".manifest.json")
    return json.loads(made_path.read_text(encoding="utf-8")) if made_path.is_file() else None


def provenance_problems(zip_path: Path) -> list[str]:
    """A package is checked against its sources only from the commit and the core its manifest
    names: from any other tree its files would differ for that reason alone."""
    made = manifest_beside(zip_path)
    if made is None:
        return []
    head = composition.git(ROOT, "rev-parse", "HEAD")
    here = head.strip() if head else None
    listed = next((p["version"] for p in made["packages"] if p["name"] == composition.CORE), None)
    errors = [] if here == made["commit"] else [f"the manifest was made at commit {made['commit']}, this tree is at {here}"]
    core = composition.core_version(ROOT)
    return errors + ([] if listed == core else [f"the manifest lists core {listed}, the installed core is {core}"])


def composition_problems(zip_path: Path, files: dict[str, bytes]) -> list[str]:
    """Against the manifest beside the zip: the same files with the same bytes, each one that comes
    from the repository or a package the same, byte for byte, as its source here, and every package
    with its own heading in the third-party notices."""
    made = manifest_beside(zip_path)
    if made is None:
        return []
    listed = {e["path"]: e for e in made["files"]}
    errors = [f"{n} is not in the manifest" for n in files if n not in listed]
    errors += [f"{n} is in the manifest, not in the package" for n in listed if n not in files]
    errors += [f"{n} differs from the manifest" for n, data in files.items() if n in listed and composition.sha256(data) != listed[n]["sha256"]]
    errors += [f"{e['path']} differs from {e['source']}" for e in listed.values() if differs(e, ROOT, e.get("source"), files)]
    # A copy of a backend package is also, byte for byte, the file of the installed package it names.
    copies = [e for e in listed.values() if "copyOf" in e and differs_from_copied(e, files)]
    errors += [f"{e['path']} differs from {e['copyOf']['package']}'s {e['copyOf']['path']}" for e in copies]
    # Each package's section opens with a line of its own: its name, version and license.
    heads = set(files.get("THIRD_PARTY_NOTICES", b"").decode("utf-8", "replace").splitlines())
    return errors + [f"{p['name']} is not in the third-party notices" for p in made["packages"] if f"{p['name']} {p['version']} ({p['license']})" not in heads]


def differs_from_copied(entry: dict, files: dict[str, bytes]) -> bool:
    copied = entry["copyOf"]
    return differs(entry, composition.package_dir(ROOT, copied["package"]), copied["path"], files)


def differs(entry: dict, base: Path, source: str | None, files: dict[str, bytes]) -> bool:
    """Whether the package's file is not, byte for byte, the source it names under `base`."""
    if source is None or entry["path"] not in files:
        return False
    found = base / source
    return not found.is_file() or found.read_bytes() != files[entry["path"]]


def verify(zip_path: Path, store: bool = False) -> int:
    # Said first: a package from another commit or another core differs from this tree everywhere.
    errors = provenance_problems(zip_path)
    with zipfile.ZipFile(zip_path) as zf:
        names = zf.namelist()
        top = names[0].split("/")[0] if names else ""
        files = contents(zf)
        errors += layout_problems(names) + links_in(zf) + file_problems(files, store) + leak_problems(files)
        errors += main_problems(zf, top, store)
        errors += check_manifest(zf, top, set(names)) if "plugin.json" in files else []
    errors += composition_problems(zip_path, files)
    for e in errors:
        print(f"[verify] {e}", file=sys.stderr)
    if errors:
        return 3
    print(f"[verify] Package OK: {zip_path.name}")
    return 0


def start_problems(zip_path: Path) -> list[str]:
    """The package's backend, unpacked on its own, starts and runs the core the build took."""
    core = composition.core_version(ROOT)
    with tempfile.TemporaryDirectory() as folder, zipfile.ZipFile(zip_path) as zf:
        zf.extractall(folder)
        started = subprocess.run(
            [sys.executable, "-I", "-c", START, str(Path(folder) / SLUG), folder],
            capture_output=True, text=True, cwd=folder, check=False,
        )
    if started.returncode != 0:
        return [f"the backend does not start: {started.stderr.strip().splitlines()[-1:]}"]
    said = started.stdout.strip()
    return [] if said == core else [f"the backend runs core {said}, the build took {core}"]


def as_ours(name: str) -> str:
    """A path of the store's layout at its place in ours."""
    return OUR_BACKEND + name.removeprefix(STORE_BACKEND) if name.startswith(STORE_BACKEND) else name


def store_problems(store_zip: Path) -> list[str]:
    """The store's layout carries the same files with the same bytes as the zip made here, its
    py_modules/ the backend ours carries in src/backend/."""
    if not ZIP.is_file():
        return [f"{ZIP.name} is missing: run `pnpm run package` first"]
    with zipfile.ZipFile(store_zip) as theirs, zipfile.ZipFile(ZIP) as ours:
        a = {as_ours(n): data for n, data in contents(theirs).items()}
        b = contents(ours)
    return [f"{n} differs between the store's layout and the package" for n in sorted(a.keys() | b.keys()) if a.get(n) != b.get(n)]


def report(errors: list[str], done: str) -> int:
    for e in errors:
        print(f"[package] {e}", file=sys.stderr)
    if errors:
        return 3
    print(f"[package] {done}")
    return 0


def check_store() -> int:
    problem = build_problem()
    if problem:
        return report([f"{problem}: run `pnpm run build` first"], "")
    with tempfile.TemporaryDirectory() as folder:
        store_zip = Path(folder) / f"{SLUG}.zip"
        write_zip(store_zip, store=True)
        if verify(store_zip, store=True):
            return 3
        errors = start_problems(store_zip) + store_problems(store_zip)
    return report(errors, "The store's layout from the build starts and matches the package")


def check_backend() -> int:
    errors = composition.backend_copy_problems(ROOT)
    advice = ["run `pnpm run core-backend` to copy the installed packages' again"] if errors else []
    return report(errors + advice, "The backend packages in src/backend/ are the installed packages'")


def make() -> int:
    problem = build_problem()
    if problem:
        print(f"[package] {problem}: run `pnpm run build` first", file=sys.stderr)
        return 2
    if check_backend():
        return 3
    write_zip(ZIP, store=False)
    write_release_files(ZIP)
    print(f"[package] Created installable archive: {ZIP.name}, with its manifest, bill of materials and sums")
    return verify(ZIP) or report(start_problems(ZIP), "The package's backend starts")


def make_test() -> int:
    """The release zip, then a test zip of the same build at a version of its own."""
    made = make()
    if made:
        return made
    version = f"{VERSION}-test.{datetime.now(timezone.utc):%Y%m%dT%H%MZ}"
    target = ROOT / f"{SLUG}-v{version}.zip"
    write_zip(target, store=False, version=version)
    write_release_files(target)
    print(f"[package] Created the test archive: {target.name}, with its manifest, bill of materials and sums")
    return verify(target)


def main(argv: list[str]) -> int:
    command = {"--backend": check_backend, "--store": check_store, "--test": make_test}.get(argv[0] if argv else "")
    if command:
        return command()
    if argv[:1] != ["--verify"]:
        return make()
    paths = [a for a in argv[1:] if a != "--store"]
    zip_path = Path(paths[0]) if paths else ZIP
    if not zip_path.is_file():
        print(f"[verify] {zip_path} not found", file=sys.stderr)
        return 2
    return verify(zip_path, store="--store" in argv)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
