"""The package: where each of its files comes from, the bill of materials, and the checks that refuse
a package whose files are not what its manifest and its sources say."""
import base64
import hashlib
import json
import sys
import zipfile
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "scripts" / "build"))

import composition  # noqa: E402
import package  # noqa: E402

CORE_VERSION = json.loads((composition.package_dir(REPO, composition.CORE) / "package.json").read_text())["version"]
CORE_PACKAGE = {"name": composition.CORE, "version": CORE_VERSION, "license": "MIT", "integrity": None}
METHODS = "backend/deck_shelves_backend/methods.py"
COPIED_METHODS = "src/backend/deck_shelves_backend/methods.py"


def write_manifest(tmp_path, made):
    (tmp_path / "deck-shelves-v3.5.0.manifest.json").write_text(json.dumps(made))


def write(target, files, mode=0o644):
    with zipfile.ZipFile(target, "w") as zf:
        for name, data in files.items():
            info = zipfile.ZipInfo(f"deck-shelves/{name}")
            info.external_attr = mode << 16
            zf.writestr(info, data)
    return target


def small_package(tmp_path):
    """A package of a few real sources, with its manifest beside it."""
    files = {
        "main.py": (REPO / "main.py").read_bytes(),
        "src/backend/paths.py": (REPO / "src" / "backend" / "paths.py").read_bytes(),
        COPIED_METHODS: (REPO / COPIED_METHODS).read_bytes(),
        "dist/index.js": b"export {};\n",
        "THIRD_PARTY_NOTICES": f"{composition.CORE} {CORE_VERSION} (MIT)\n".encode(),
    }
    target = write(tmp_path / "deck-shelves-v3.5.0.zip", files)
    made = composition.manifest(REPO, target, files, [CORE_PACKAGE])
    write_manifest(tmp_path, made)
    return target, files, made


@pytest.mark.parametrize(
    "name, origin",
    [
        ("dist/index.js", composition.Origin(built=True)),
        ("dist/chunks/pt-BR-1a2b.js", composition.Origin(built=True)),
        ("THIRD_PARTY_NOTICES", composition.Origin(built=True)),
        (
            "src/backend/deck_shelves_backend/store/folders.py",
            composition.Origin(
                "src/backend/deck_shelves_backend/store/folders.py",
                composition.CORE,
                "backend/deck_shelves_backend/store/folders.py",
            ),
        ),
        (
            "src/backend/shelveslabs_data/methods.py",
            composition.Origin(
                "src/backend/shelveslabs_data/methods.py", composition.DATA, "backend/shelveslabs_data/methods.py"
            ),
        ),
        ("src/backend/loader_place.py", composition.Origin("src/backend/loader_place.py")),
        ("NOTICE.md", composition.Origin("NOTICE.md")),
        ("assets/tab-icon.svg", composition.Origin("assets/tab-icon.svg")),
    ],
)
def test_each_file_comes_from_the_repository_or_the_build_and_a_backend_copy_names_its_package(name, origin):
    assert composition.origin_of(name) == origin


def test_the_manifest_names_each_files_origin_and_sha256(tmp_path):
    target, files, made = small_package(tmp_path)
    assert made["package"] == target.name
    assert made["sha256"] == hashlib.sha256(target.read_bytes()).hexdigest()
    assert made["build"] == "pnpm run build"
    assert made["packages"] == [CORE_PACKAGE]
    by_path = {e["path"]: e for e in made["files"]}
    assert by_path["src/backend/paths.py"] == {
        "path": "src/backend/paths.py",
        "sha256": hashlib.sha256(files["src/backend/paths.py"]).hexdigest(),
        "size": len(files["src/backend/paths.py"]),
        "source": "src/backend/paths.py",
    }
    digest = hashlib.sha256(files[COPIED_METHODS]).hexdigest()
    assert by_path[COPIED_METHODS]["source"] == COPIED_METHODS
    assert by_path[COPIED_METHODS]["copyOf"] == {
        "package": composition.CORE, "version": CORE_VERSION, "path": METHODS, "sha256": digest,
    }
    assert by_path["dist/index.js"]["built"] is True


def test_the_manifest_says_the_commit_and_the_sources_that_are_not_the_commits(tmp_path):
    _, _, made = small_package(tmp_path)
    head = composition.git(REPO, "rev-parse", "HEAD")
    assert made["commit"] == (head.strip() if head else None)
    assert set(made["changed"]) <= {"main.py", "src/backend/paths.py", COPIED_METHODS}


def test_sources_whose_bytes_cannot_be_hashed_all_count_as_changed(monkeypatch):
    real = composition.git
    monkeypatch.setattr(composition, "git", lambda root, *args: None if args[0] == "hash-object" else real(root, *args))
    assert composition.changed_since_commit(REPO, ["main.py", "NOTICE.md"]) == ["main.py", "NOTICE.md"]


def test_the_lockfiles_integrity_is_read_by_name_and_version():
    lockfile = (
        "packages:\n\n"
        "  '@scope/lib@1.2.3':\n    resolution: {integrity: sha512-AAAA}\n    engines: {node: '>=18'}\n\n"
        "  plain@4.0.1:\n    resolution: {integrity: sha512-BBBB}\n"
    )
    assert composition.integrities(lockfile) == {"@scope/lib@1.2.3": "sha512-AAAA", "plain@4.0.1": "sha512-BBBB"}


def test_the_bill_of_materials_lists_each_package_with_its_license_and_hash():
    digest = hashlib.sha512(b"tarball").digest()
    made = {
        "sha256": "ab" * 32,
        "packages": [
            {"name": "@scope/lib", "version": "1.2.3", "license": "MIT", "integrity": "sha512-" + base64.b64encode(digest).decode()},
            {"name": "plain", "version": "4.0.1", "license": "(MIT OR Apache-2.0)", "integrity": None},
        ],
    }
    about = {"name": "deck-shelves", "version": "3.5.0", "license": "BSD-3-Clause"}
    bom = composition.bill_of_materials(about, made)
    assert (bom["bomFormat"], bom["specVersion"]) == ("CycloneDX", "1.6")
    assert bom["metadata"]["component"]["hashes"] == [{"alg": "SHA-256", "content": "ab" * 32}]
    scoped, plain = bom["components"]
    assert (scoped["group"], scoped["name"], scoped["purl"]) == ("@scope", "lib", "pkg:npm/%40scope/lib@1.2.3")
    assert scoped["licenses"] == [{"license": {"id": "MIT"}}]
    assert scoped["hashes"] == [{"alg": "SHA-512", "content": digest.hex()}]
    assert "group" not in plain and "hashes" not in plain
    assert plain["licenses"] == [{"expression": "(MIT OR Apache-2.0)"}]
    assert bom["dependencies"] == [{"ref": "deck-shelves@3.5.0", "dependsOn": [scoped["bom-ref"], plain["bom-ref"]]}]
    assert composition.bill_of_materials(about, made) == bom


def test_a_package_that_matches_its_manifest_and_sources_passes(tmp_path):
    target, files, _ = small_package(tmp_path)
    assert package.provenance_problems(target) == []
    assert package.composition_problems(target, files) == []


def test_a_test_builds_package_json_differs_from_the_repositorys_only_by_its_version():
    version = f"{package.VERSION}-test.20261204T1507Z"
    test_build = package.stamped(version)
    assert json.loads(test_build)["version"] == version
    assert package.package_problems(test_build) == []
    assert package.package_problems((REPO / "package.json").read_bytes()) == []
    other = test_build.replace(b'"type": "module"', b'"type": "commonjs"')
    assert package.package_problems(other) == ["package.json differs from the repo"]
    loose = package.stamped(f"{package.VERSION}-anything")
    assert package.package_problems(loose) == ["package.json differs from the repo"]


def test_a_test_builds_manifest_says_its_package_json_was_stamped_from_the_repositorys(tmp_path):
    files = {"package.json": package.stamped(f"{package.VERSION}-test.20261204T1507Z")}
    target = write(tmp_path / "deck-shelves-v3.5.0.zip", files)
    made = composition.manifest(REPO, target, files, [CORE_PACKAGE])
    entry = package.as_stamped(made["files"][0], files)
    assert "source" not in entry and entry["stampedFrom"] == "package.json"
    release = {"package.json": (REPO / "package.json").read_bytes()}
    assert package.as_stamped(made["files"][0] | {"source": "package.json"}, release)["source"] == "package.json"


def test_a_package_from_another_commit_is_refused_and_said_first(tmp_path, capsys):
    target, _, made = small_package(tmp_path)
    write_manifest(tmp_path, made | {"commit": "0" * 40})
    head = composition.git(REPO, "rev-parse", "HEAD")
    assert package.verify(target) == 3
    first = capsys.readouterr().err.splitlines()[0]
    assert first == f"[verify] the manifest was made at commit {'0' * 40}, this tree is at {head.strip() if head else None}"


def test_a_package_of_another_core_is_refused(tmp_path):
    target, _, made = small_package(tmp_path)
    write_manifest(tmp_path, made | {"packages": [CORE_PACKAGE | {"version": "9.9.9"}]})
    assert package.provenance_problems(target) == [f"the manifest lists core 9.9.9, the installed core is {CORE_VERSION}"]


def test_a_file_changed_after_the_manifest_is_refused(tmp_path):
    target, files, _ = small_package(tmp_path)
    files["src/backend/paths.py"] += b"\n# changed\n"
    assert package.composition_problems(target, files) == [
        "src/backend/paths.py differs from the manifest",
        "src/backend/paths.py differs from src/backend/paths.py",
    ]


def test_a_core_file_that_is_not_the_installed_cores_is_refused(tmp_path):
    target, files, _ = small_package(tmp_path)
    files[COPIED_METHODS] += b"\n# changed\n"
    assert package.composition_problems(target, files) == [
        f"{COPIED_METHODS} differs from the manifest",
        f"{COPIED_METHODS} differs from {COPIED_METHODS}",
        f"{COPIED_METHODS} differs from {composition.CORE}'s {METHODS}",
    ]


def test_a_file_the_manifest_does_not_list_or_one_it_lists_and_lacks_is_refused(tmp_path):
    target, files, _ = small_package(tmp_path)
    files["src/backend/extra.py"] = b"print('x')\n"
    del files["dist/index.js"]
    assert package.composition_problems(target, files) == [
        "src/backend/extra.py is not in the manifest",
        "dist/index.js is in the manifest, not in the package",
    ]


def test_a_package_the_notices_do_not_name_is_refused(tmp_path):
    target, files, _ = small_package(tmp_path)
    files["THIRD_PARTY_NOTICES"] = b"nothing here\n"
    problems = package.composition_problems(target, files)
    assert f"{composition.CORE} is not in the third-party notices" in problems


def test_the_notices_name_a_package_only_by_its_heading_line(tmp_path):
    target, files, _ = small_package(tmp_path)
    files["THIRD_PARTY_NOTICES"] = f"Parts of {composition.CORE} {CORE_VERSION} (MIT) are below.\n".encode()
    problems = package.composition_problems(target, files)
    assert f"{composition.CORE} is not in the third-party notices" in problems


def test_a_package_without_a_manifest_beside_it_is_checked_without_one(tmp_path):
    target = write(tmp_path / "deck-shelves-v3.5.0.zip", {"main.py": b""})
    assert package.composition_problems(target, {"main.py": b""}) == []


def test_unsafe_paths_links_binaries_and_source_maps_are_refused(tmp_path):
    assert package.layout_problems(["deck-shelves/a", "other/b", "deck-shelves/../c"]) == [
        "the package has 2 top folders",
        "unsafe path deck-shelves/../c",
    ]
    with zipfile.ZipFile(write(tmp_path / "links.zip", {"main.py": b""}, mode=0o120777)) as zf:
        assert package.links_in(zf) == ["deck-shelves/main.py is a link"]
    problems = package.file_problems({"src/backend/tool": b"\x7fELF\x02", "dist/index.js.map": b"{}"})
    assert "src/backend/tool is an executable binary" in problems
    assert "the package carries sourcemaps (development build)" in problems


# Each made up when the test runs, so no file of the repository holds a secret's shape whole.
@pytest.mark.parametrize("text", [
    b"-----BEGIN OPENSSH PRIVATE" + b" KEY-----",
    b"token: ghp_" + b"x" * 36,
    b"github_pat_" + b"x1" * 30,
    b"//registry.npmjs.org/:_authToken=npm_" + b"x" * 36,
    b"AKIA" + b"X" * 16,
    b"xoxb-" + b"1" * 12,
    b"DECK_SUDO" + b"_PASS=hunter2",
    b"steamLoginSecure=76561198000000042%7C%7CeyJ" + b"x" * 12 + b".eyJ" + b"y" * 12 + b"." + b"z" * 12,
    b'"/Users/someone/Projects/a.ts"',
    b"http://192.168.0.12:8081/json",
    b"someone@gmail.com",
])
def test_a_file_shaped_like_a_secret_or_holding_personal_data_is_refused(text):
    files = {"dist/index.js": b"export {};\n" + text, "NOTICE.md": b"credits"}
    assert package.leak_problems(files) == ["dist/index.js holds what looks like a secret or personal data"]


def test_key_files_are_refused_and_ordinary_text_passes():
    files = {".env": b"", "assets/.env.local": b"", "src/backend/cert.pem": b"", "id.key": b"", "README.md": b"# Deck Shelves"}
    assert package.leak_problems(files) == [
        ".env is a file that carries keys",
        "assets/.env.local is a file that carries keys",
        "src/backend/cert.pem is a file that carries keys",
        "id.key is a file that carries keys",
    ]
    clean = {"dist/index.js": b"const a = { token: x }; // /home/deck/homebrew", "main.py": b"steamid=76561198000000042"}
    assert package.leak_problems(clean) == []


def test_the_scan_runs_with_every_check_of_a_package(tmp_path):
    target = write(tmp_path / "deck-shelves-v3.5.0.zip", {"main.py": b"x = 'ghp_" + b"x" * 36 + b"'"})
    assert package.verify(target) == 3


def test_the_backend_is_required_at_its_path_in_the_tree_and_in_py_modules_in_the_stores_layout():
    ours, theirs = package.file_problems({}), package.file_problems({}, store=True)
    assert "missing src/backend/loader_place.py" in ours and "missing py_modules/loader_place.py" not in ours
    assert "missing py_modules/deck_shelves_backend/methods.py" in theirs and f"missing {COPIED_METHODS}" not in theirs


def test_a_backend_that_runs_another_core_is_refused(tmp_path):
    main = b"class Plugin:\n    async def core_version(self):\n        return '0.0.0-other'\n"
    target = write(tmp_path / "other.zip", {"main.py": main})
    assert package.start_problems(target) == [f"the backend runs core 0.0.0-other, the build took {CORE_VERSION}"]


def test_the_backend_starts_with_the_loaders_logger_and_a_settings_folder(tmp_path):
    main = (
        "import decky\n"
        "class Plugin:\n"
        "    async def core_version(self):\n"
        "        decky.logger.info('asked')\n"
        f"        return '{CORE_VERSION}' if decky.DECKY_PLUGIN_SETTINGS_DIR else ''\n"
    ).encode()
    assert package.start_problems(write(tmp_path / "logs.zip", {"main.py": main})) == []


def test_a_backend_that_does_not_start_is_refused(tmp_path):
    target = write(tmp_path / "broken.zip", {"main.py": b"import nowhere\n"})
    (problem,) = package.start_problems(target)
    assert problem.startswith("the backend does not start") and "nowhere" in problem


def test_the_stores_layout_must_carry_the_packages_files(tmp_path, monkeypatch):
    ours = write(tmp_path / "ours.zip", {"main.py": b"a", "dist/index.js": b"b"}, mode=0o755)
    monkeypatch.setattr(package, "ZIP", ours)
    same = write(tmp_path / "same.zip", {"main.py": b"a", "dist/index.js": b"b"})
    assert package.store_problems(same) == []
    other = write(tmp_path / "other.zip", {"main.py": b"a", "py_modules/x.py": b"c"})
    assert package.store_problems(other) == [
        "dist/index.js differs between the store's layout and the package",
        "src/backend/x.py differs between the store's layout and the package",
    ]


def test_the_stores_py_modules_is_the_backend_the_package_carries_in_src_backend(tmp_path, monkeypatch):
    backend = {"paths.py": b"p", "deck_shelves_backend/m.py": b"m"}
    ours = {"main.py": b"a", **{f"src/backend/{name}": data for name, data in backend.items()}}
    monkeypatch.setattr(package, "ZIP", write(tmp_path / "ours.zip", ours, mode=0o755))
    store = {"main.py": b"a", **{f"py_modules/{name}": data for name, data in backend.items()}}
    assert package.store_problems(write(tmp_path / "store.zip", store)) == []
    store["py_modules/paths.py"] = b"q"
    assert package.store_problems(write(tmp_path / "store.zip", store)) == [
        "src/backend/paths.py differs between the store's layout and the package",
    ]


def core_beside_copy(root, core, copy):
    """A tree with an installed core and its copy of the core's backend, each from {path: bytes}."""
    installed = root / "node_modules" / composition.CORE / "backend" / "deck_shelves_backend"
    for base, found in ((installed, core), (root / "src" / "backend" / "deck_shelves_backend", copy)):
        for name, data in found.items():
            (base / name).parent.mkdir(parents=True, exist_ok=True)
            (base / name).write_bytes(data)
    return root


def test_the_trees_copies_of_the_backend_packages_are_the_installed_packages():
    assert composition.backend_copy_problems(REPO) == []


def test_the_data_library_is_found_where_the_cores_resolution_finds_it(tmp_path):
    store = tmp_path / "node_modules" / ".store" / "core@1" / "node_modules"
    (store / composition.CORE).mkdir(parents=True)
    (store / composition.DATA).mkdir(parents=True)
    (tmp_path / "node_modules" / "@deck-shelves").mkdir()
    (tmp_path / "node_modules" / composition.CORE).symlink_to(store / composition.CORE)
    assert composition.package_dir(tmp_path, composition.DATA) == (store / composition.DATA).resolve()


def test_the_manifest_lists_the_data_library_the_backend_copy_comes_from():
    packages = composition.packages_of(REPO, [])
    assert [p["name"] for p in packages] == [composition.CORE, composition.DATA]


def test_a_copy_missing_adding_or_changing_a_core_file_is_refused(tmp_path):
    core = {"a.py": b"a", "store/b.py": b"b", "c.py": b"c", "__pycache__/a.pyc": b"x"}
    copy = {"a.py": b"a", "store/b.py": b"B", "d.py": b"d", "store/__pycache__/b.pyc": b"y"}
    copied = "src/backend/deck_shelves_backend/"
    assert composition.backend_copy_problems(core_beside_copy(tmp_path, core, copy)) == [
        f"{copied}c.py is missing",
        f"{copied}d.py is not in {composition.CORE}",
        f"{copied}store/b.py differs from {composition.CORE}'s",
    ]


def test_a_copy_equal_to_the_core_but_for_bytecode_caches_passes(tmp_path):
    core = {"a.py": b"a", "__pycache__/a.pyc": b"x"}
    assert composition.backend_copy_problems(core_beside_copy(tmp_path, core, {"a.py": b"a"})) == []
