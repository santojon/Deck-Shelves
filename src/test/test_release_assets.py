"""Picking the files a release publishes, before they are attested, and checking them once uploaded."""
import hashlib
import io
import json
import subprocess
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
SCRIPT = REPO / "scripts" / "ci" / "release_assets.py"
sys.path.insert(0, str(SCRIPT.parent))

import release_assets  # noqa: E402

BESIDE = [".manifest.json", ".cdx.json", ".sha256"]


def package(folder, version="3.5.0", beside=BESIDE):
    stem = folder / f"deck-shelves-v{version}"
    for suffix in [".zip", *beside]:
        Path(f"{stem}{suffix}").write_bytes(f"{version}{suffix}".encode())
    return [f"{stem}{suffix}" for suffix in [".zip", *beside]]


def picked(folder):
    return subprocess.run([sys.executable, str(SCRIPT), "pick", str(folder)], capture_output=True, text=True)


def test_one_package_with_its_files_beside_it_is_picked_as_step_outputs(tmp_path):
    files = package(tmp_path)
    done = picked(tmp_path)
    assert done.returncode == 0
    assert done.stdout == f"package={files[0]}\nfiles<<FILES\n" + "\n".join(files) + "\nFILES\n"


def test_no_package_fails(tmp_path):
    done = picked(tmp_path)
    assert done.returncode == 1
    assert "expected one package, found 0" in done.stderr
    assert done.stdout == ""


def test_two_packages_fail(tmp_path):
    package(tmp_path, "3.5.0")
    package(tmp_path, "3.5.1")
    done = picked(tmp_path)
    assert done.returncode == 1
    assert "expected one package, found 2" in done.stderr
    assert done.stdout == ""


def test_a_package_without_its_manifest_fails(tmp_path):
    package(tmp_path, beside=[".cdx.json", ".sha256"])
    files, errors = release_assets.pick(str(tmp_path))
    assert files[0].endswith("deck-shelves-v3.5.0.zip")
    assert errors == [f"missing beside the package: {tmp_path}/deck-shelves-v3.5.0.manifest.json"]
    assert picked(tmp_path).returncode == 1


def test_other_zips_in_the_folder_are_not_packages(tmp_path):
    files = package(tmp_path)
    (tmp_path / "notes.zip").write_bytes(b"x")
    assert release_assets.pick(str(tmp_path)) == (files, [])


def release(files, changed=None):
    assets = []
    for f in files:
        name = Path(f).name
        digest = hashlib.sha256(Path(f).read_bytes()).hexdigest()
        assets.append({"name": name, "digest": f"sha256:{(changed or {}).get(name, digest)}"})
    return {"id": 7, "draft": True, "assets": assets}


@pytest.mark.parametrize("given", ["matched", "changed", "missing"])
def test_the_uploaded_files_must_have_the_local_bytes(tmp_path, given):
    files = package(tmp_path)
    answer = {
        "matched": release(files),
        "changed": release(files, {"deck-shelves-v3.5.0.zip": "0" * 64}),
        "missing": release(files[1:]),
    }[given]
    done = subprocess.run(
        [sys.executable, str(SCRIPT), "match", *files], input=json.dumps(answer), capture_output=True, text=True
    )
    expected = {
        "matched": "",
        "changed": "deck-shelves-v3.5.0.zip was uploaded as sha256:" + "0" * 64,
        "missing": "deck-shelves-v3.5.0.zip was not uploaded",
    }[given]
    assert done.returncode == (0 if given == "matched" else 1)
    assert expected in done.stderr


def test_a_release_without_assets_matches_nothing(tmp_path):
    files = package(tmp_path)
    assert len(release_assets.mismatches({}, files)) == 4


def test_a_call_without_a_command_says_how_to_call(monkeypatch, capsys):
    monkeypatch.setattr(sys, "stdin", io.StringIO("{}"))
    assert release_assets.main(["match"]) == 2
    assert "pick [folder]" in capsys.readouterr().err


VERIFY = REPO / "scripts" / "ci" / "verify-attestations.sh"
# A stand-in for the GitHub CLI: it keeps each call's arguments and fails the first GH_FAILS calls.
GH = '#!/bin/sh\necho "$*" >> "$GH_LOG"\n[ "$(wc -l < "$GH_LOG")" -gt "$GH_FAILS" ]\n'
RUN = {
    "GITHUB_REPOSITORY": "santojon/Deck-Shelves",
    "GITHUB_WORKFLOW_REF": "santojon/Deck-Shelves/.github/workflows/release.yml@refs/tags/v3.5.0",
    "GITHUB_REF": "refs/tags/v3.5.0",
    "GITHUB_SHA": "0123abcd",
    "VERIFY_PAUSE": "0",
}


def verify(tmp_path, files, fails=0, run=RUN):
    tools = tmp_path / "tools"
    tools.mkdir(exist_ok=True)
    (tools / "gh").write_text(GH)
    (tools / "gh").chmod(0o755)
    log = tmp_path / "gh.log"
    log.write_text("")
    env = {"PATH": f"{tools}:/usr/bin:/bin", "GH_LOG": str(log), "GH_FAILS": str(fails), **run}
    done = subprocess.run(["bash", str(VERIFY), *files], env=env, capture_output=True, text=True)
    return done, log.read_text().splitlines()


def test_each_file_is_verified_against_this_repository_workflow_ref_and_commit(tmp_path):
    done, calls = verify(tmp_path, ["a.zip", "a.manifest.json"])
    assert done.returncode == 0
    assert calls == [
        f"attestation verify {name} --repo santojon/Deck-Shelves "
        "--signer-workflow santojon/Deck-Shelves/.github/workflows/release.yml "
        "--source-ref refs/tags/v3.5.0 --source-digest 0123abcd"
        for name in ["a.zip", "a.manifest.json"]
    ]


def test_a_check_that_fails_once_is_tried_again(tmp_path):
    done, calls = verify(tmp_path, ["a.zip"], fails=1)
    assert done.returncode == 0
    assert len(calls) == 2


def test_a_check_that_keeps_failing_stops_the_release(tmp_path):
    done, calls = verify(tmp_path, ["a.zip", "b.zip"], fails=99)
    assert done.returncode == 1
    assert len(calls) == 3
    assert all(" a.zip " in call for call in calls)
    assert "the attestation of a.zip does not verify" in done.stderr


def test_no_file_or_a_run_without_its_identity_is_refused(tmp_path):
    assert verify(tmp_path, [])[0].returncode == 2
    partial = {k: v for k, v in RUN.items() if k != "GITHUB_SHA"}
    done, calls = verify(tmp_path, ["a.zip"], run=partial)
    assert done.returncode != 0 and calls == []
