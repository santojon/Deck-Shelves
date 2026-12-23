"""The update from the 3.4 line and the way back, on real backends: the 3.4.2 release's backend,
taken from its tag, writes its folders as its users have them; this backend imports them at its
first start and never touches them; the 3.4.2 backend then finds them as it left them."""
import asyncio
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import types
import zipfile
from pathlib import Path

import pytest

sys.modules.setdefault("decky", types.ModuleType("decky"))

import main  # noqa: E402
from deck_shelves_backend.host import LocalDisk  # noqa: E402
from deck_shelves_backend.store.folders import canonical_folder  # noqa: E402
from loader_place import LoaderPlace  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
RELEASE = "v3.4.2"
SALT = "00112233445566778899aabbccddeeff"
OWNER = "0123456789abcdef"
OTHER = "fedcba9876543210"
DEVICE = "aaaabbbbccccdddd"

# The 3.4.2 backend as the loader runs it: a process of its own, its plugin class, one call per step.
DRIVER = """
import asyncio, json, sys
sys.path[:0] = sys.argv[1:3]
import main
plugin = main.Plugin()
answers = [asyncio.run(getattr(plugin, name)(*args)) for name, args in json.load(sys.stdin)]
with open(sys.argv[3], "w") as out:
    json.dump(answers, out)
"""


def shelf(shelf_id, title, tab="all"):
    return {"id": shelf_id, "title": title, "source": {"type": "tab", "tab": tab}}


SHELVES = [shelf("couch", "Couch games"), shelf("short", "Short sessions", "installed"), shelf("new", "New arrivals")]
SETTINGS = {
    "enabled": True,
    "shelves": SHELVES,
    "smartShelvesEnabled": True,
    "smartShelves": [{"id": "tonight", "title": "Tonight", "mode": "quick_play"}],
    "profiles": [
        {"id": "handheld", "name": "Handheld", "createdAt": "2026-11-01", "snapshot": {"hideRecents": True}},
        {"id": "docked", "name": "Docked", "createdAt": "2026-11-02", "snapshot": {"hideRecents": False}},
    ],
    "activeProfileName": "Handheld",
    "cloudSyncEnabled": True,
    "accountSettings": {"owner": OWNER, "buckets": {OTHER: {"shelves": [shelf("theirs", "Theirs")]}}},
}
PIN = {"id": "pin:620", "appId": 620, "rank": 1, "updatedAt": 5, "deviceId": DEVICE}


def call(name, *args):
    return [name, list(args)]


def saved(settings):
    return call("set_settings", {"settings": settings})


def run(coroutine):
    return asyncio.run(coroutine)


def titles(settings):
    return [entry["title"] for entry in settings["shelves"]]


def contents(*folders):
    """Every file under the folders, by content, but this line's own folder."""
    found = {}
    for folder in folders:
        for root, dirs, names in os.walk(folder):
            dirs[:] = [d for d in dirs if d != "core"]
            for name in names:
                path = os.path.join(root, name)
                found[path] = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    return found


class Lines(list):
    def __getattr__(self, level):
        return lambda message: self.append((level, message))


@pytest.fixture(scope="module")
def release(tmp_path_factory):
    """The 3.4.2 backend as its tag holds it, beside a stand-in for the loader's module."""
    folder = tmp_path_factory.mktemp("release")
    archive = folder / "release.zip"
    asked = ["git", "-C", str(REPO), "archive", "--format=zip", f"--output={archive}", RELEASE, "main.py", "src/backend"]
    if not shutil.which("git") or subprocess.run(asked, capture_output=True).returncode != 0:
        # CI fetches the tag, so there its absence fails instead of skipping the update's cases.
        (pytest.fail if os.environ.get("CI") else pytest.skip)(f"this clone has no {RELEASE} tag")
    with zipfile.ZipFile(archive) as files:
        files.extractall(folder / "plugin")
    (folder / "loader").mkdir()
    (folder / "loader" / "decky.py").write_text('import logging\nlogger = logging.getLogger("loader")\n')
    return folder


class Device:
    """A home with the folder the loader gives the plugin, where either line's backend starts."""

    def __init__(self, release, home):
        self.release = release
        self.home = home
        self.own = home / "homebrew" / "settings" / "deck-shelves"
        self.canonical = Path(canonical_folder(LoaderPlace(main.decky), LocalDisk()))
        self.fallback = home / ".config" / "decky-loader" / "settings" / "deck-shelves"

    def earlier(self, *steps):
        """One run of the 3.4.2 backend; the answer of each step."""
        answers = self.home / "answers.json"
        plugin, loader = self.release / "plugin", self.release / "loader"
        program = [sys.executable, "-I", "-c", DRIVER, str(plugin), str(loader), str(answers)]
        subprocess.run(program, input=json.dumps(steps), text=True, check=True)
        return json.loads(answers.read_text())

    def used_3_4_2(self):
        """A user's days on 3.4.2: their settings, a salt, a daily, a manual and a pre-import snapshot.
        Answers what it shows at the end."""
        renamed = {**SETTINGS, "shelves": [shelf("couch", "Couch"), *SHELVES[1:]]}
        steps = [call("_main"), call("keep_account_salt", {"salt": SALT}), saved(renamed), call("create_backup")]
        steps += [call("create_pre_import_backup", {"kind": "import"}), saved(SETTINGS), call("get_settings")]
        return self.earlier(*steps, call("_unload"))[-2]

    def start(self):
        """A start of this line's backend: a new process to the loader, so a new store."""
        main.backend.cache_clear()
        plugin = main.Plugin()
        run(plugin._main())
        return plugin

    def updated_and_used(self):
        """The update, then a session that changes a title, pins a game and takes snapshots."""
        plugin = self.start()
        shown = run(plugin.get_settings())
        changed = {**shown, "shelves": [{**shown["shelves"][0], "title": "Couch (3.5)"}, *shown["shelves"][1:]]}
        run(plugin.set_settings({"settings": {**changed, "pinnedGames": [PIN], "verboseLoggingEnabled": True}}))
        run(plugin.create_backup())
        run(plugin.create_safety_snapshot({"kind": "profile"}))
        run(plugin._unload())
        return plugin

    def earlier_files(self):
        return contents(self.own, self.canonical, self.fallback)

    def own_files(self):
        return contents(self.own / "core")

    def shared_record(self):
        return (self.canonical / "core" / "settings.json").read_bytes()


@pytest.fixture
def device(monkeypatch, tmp_path, release):
    home = tmp_path / "home"
    monkeypatch.setenv("HOME", str(home))
    monkeypatch.setenv("XDG_DATA_HOME", str(home / ".local" / "share"))
    monkeypatch.setenv("DECKY_PLUGIN_SETTINGS_DIR", str(home / "homebrew" / "settings" / "deck-shelves"))
    monkeypatch.delenv("DECK_SHELVES_SETTINGS_DIR", raising=False)
    monkeypatch.setattr(main.decky, "logger", Lines(), raising=False)
    main.backend.cache_clear()
    yield Device(release, home)
    main.backend.cache_clear()


def test_3_4_2_keeps_its_record_in_the_loaders_folder_and_a_copy_in_the_data_folder(device):
    device.used_3_4_2()
    for folder in (device.own, device.canonical):
        assert json.loads((folder / "settings.json").read_text())["rev"] == 3
        assert json.loads((folder / "account.json").read_text()) == {"salt": SALT}
    assert len(list((device.own / "backups").iterdir())) == 3


def test_the_first_start_takes_what_3_4_2_left_and_changes_none_of_its_files(device):
    device.used_3_4_2()
    before = device.earlier_files()
    plugin = device.start()

    shown = run(plugin.get_settings())
    assert titles(shown) == ["Couch games", "Short sessions", "New arrivals"]
    assert [profile["name"] for profile in shown["profiles"]] == ["Handheld", "Docked"]
    assert shown["activeProfileName"] == "Handheld" and shown["cloudSyncEnabled"] is True
    assert shown["accountSettings"] == SETTINGS["accountSettings"]
    assert run(plugin.keep_account_salt({"salt": ""})) == {"salt": SALT}
    marker = run(plugin.earlier_import_marker())
    assert (marker["source"], marker["rev"]) == ("record", 3)
    assert marker["copied"] == {"document": True, "snapshots": 3, "salt": True}
    imported = [entry for entry in run(plugin.list_backups())["backups"] if "-import" in entry["name"]]
    assert len(imported) == 3

    device.updated_and_used()
    assert device.earlier_files() == before
    assert device.shared_record() == (device.own / "core" / "settings.json").read_bytes()


def test_3_4_2_finds_its_settings_as_it_left_them_after_the_update(device):
    kept = device.used_3_4_2()
    before = device.earlier_files()
    device.updated_and_used()

    _, shown = device.earlier(call("_main"), call("get_settings"))
    assert shown == kept
    assert device.earlier_files() == before


def test_going_back_to_3_4_2_leaves_this_lines_settings_for_the_next_update(device):
    device.used_3_4_2()
    device.updated_and_used()
    ours, shared = device.own_files(), device.shared_record()
    assert ours

    backlog = {**SETTINGS, "shelves": [*SHELVES, shelf("backlog", "Backlog")]}
    device.earlier(call("_main"), saved(backlog), call("clear_backups"), call("_unload"))
    assert device.own_files() == ours
    assert device.shared_record() == shared
    assert run(device.start().get_settings())["shelves"][0]["title"] == "Couch (3.5)"


def test_a_switch_between_the_zip_and_the_store_install_keeps_this_lines_settings(device, monkeypatch):
    device.used_3_4_2()
    device.updated_and_used()
    before = device.earlier_files()
    # The store's install folder differs from the ZIP's only by the case of its name, which some file
    # systems fold; any other name stands for it here.
    monkeypatch.setenv("DECKY_PLUGIN_SETTINGS_DIR", str(device.own.with_name("deck-shelves-store")))
    assert run(device.start().get_settings())["shelves"][0]["title"] == "Couch (3.5)"

    monkeypatch.setenv("DECKY_PLUGIN_SETTINGS_DIR", str(device.own))
    assert run(device.start().get_settings())["shelves"][0]["title"] == "Couch (3.5)"
    assert device.earlier_files() == before


def test_the_next_update_imports_nothing_on_its_own_and_import_again_brings_the_3_4_changes(device):
    device.used_3_4_2()
    marker = run(device.updated_and_used().earlier_import_marker())
    backlog = {**SETTINGS, "shelves": [*SHELVES, shelf("backlog", "Backlog")]}
    device.earlier(call("_main"), saved(backlog), call("_unload"))
    before = device.earlier_files()

    plugin = device.start()
    assert run(plugin.earlier_import_marker()) == marker
    assert titles(run(plugin.get_settings())) == ["Couch (3.5)", "Short sessions", "New arrivals"]
    summary = run(plugin.earlier_settings())
    assert (summary["rev"], summary["shelves"], summary["profiles"]) == (4, 4, 2)

    again = run(plugin.import_earlier_settings())
    assert titles(again["state"]) == ["Couch games", "Short sessions", "New arrivals", "Backlog"]
    assert again["state"]["pinnedGames"] == [PIN] and again["state"]["verboseLoggingEnabled"] is True
    names = [entry["name"] for entry in run(plugin.list_backups())["backups"]]
    assert any(name.endswith("-pre-import.json") for name in names)
    assert device.earlier_files() == before



def test_the_imported_snapshots_keep_the_time_3_4_2_took_them(device):
    device.used_3_4_2()
    three_days_ago = time.time() - 3 * 86400
    for index, snapshot in enumerate(sorted((device.own / "backups").iterdir())):
        os.utime(snapshot, (three_days_ago + index, three_days_ago + index))
    taken = sorted(int(path.stat().st_mtime) for path in (device.own / "backups").iterdir())
    plugin = device.start()

    imported = [entry for entry in run(plugin.list_backups())["backups"] if "-import" in entry["name"]]
    assert sorted(int(entry["mtime"]) for entry in imported) == taken
