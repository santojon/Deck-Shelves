"""The tab plugin's settings files: listed and read as text, and never touched."""
import asyncio
import hashlib
import os

import pytest

import tab_settings
from edition_methods import EditionMethods


def _file(folder, name, text, modified):
    path = folder / name
    path.write_text(text, encoding="utf-8")
    os.utime(path, (modified, modified))
    return path


def _state(folder):
    return {
        path.name: (hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else "dir", path.lstat().st_mtime)
        for path in folder.iterdir()
    }


@pytest.fixture
def folder(tmp_path):
    where = tmp_path / "settings" / "TabMaster"
    where.mkdir(parents=True)
    _file(where, "settings.json", '{"usersDict": {}}', 3_000)
    # The names say the opposite of the times: the newer one has the older stamp.
    _file(where, "settings-2026-01-01.json", '{"older": "name"}', 2_000)
    _file(where, "settings-2025-01-01.json", '{"newer": "name"}', 2_500)
    _file(where, "notes.txt", "not a settings file", 1_000)
    (where / "old.json").mkdir()
    (where / "elsewhere.json").symlink_to(tmp_path / "outside.json")
    (tmp_path / "outside.json").write_text("{}", encoding="utf-8")
    return where


def test_lists_the_live_file_then_the_backups_newest_first_by_time(folder):
    files = tab_settings.settings_files(str(folder))

    assert [f["name"] for f in files] == ["settings.json", "settings-2025-01-01.json", "settings-2026-01-01.json"]
    assert files[0]["live"] is True and files[1]["live"] is False
    assert files[1]["modified"] == 2_500


def test_reading_every_file_leaves_the_folder_as_it_was(folder):
    before = _state(folder)

    for name in ["", "settings.json", "settings-2025-01-01.json", "settings-2026-01-01.json", "x.json"]:
        tab_settings.read_settings(name, str(folder))

    assert _state(folder) == before


def test_reads_the_live_file_without_a_name(folder):
    read = tab_settings.read_settings("", str(folder))

    assert read["ok"] is True
    assert read["name"] == "settings.json"
    assert read["text"] == '{"usersDict": {}}'
    assert len(read["files"]) == 3


def test_reads_a_listed_backup_by_its_name(folder):
    read = tab_settings.read_settings("settings-2026-01-01.json", str(folder))

    assert read["ok"] is True and read["text"] == '{"older": "name"}'


@pytest.mark.parametrize("name", ["notes.txt", "elsewhere.json", "../settings.json", "old.json", "missing.json"])
def test_refuses_a_name_off_the_list(folder, name):
    read = tab_settings.read_settings(name, str(folder))

    assert read == {"ok": False, "error": "not_listed", "files": tab_settings.settings_files(str(folder))}


def test_takes_the_newest_backup_without_a_live_file(folder):
    (folder / "settings.json").unlink()

    read = tab_settings.read_settings("", str(folder))

    assert read["name"] == "settings-2025-01-01.json" and read["text"] == '{"newer": "name"}'


def test_says_none_was_found_without_any_file(tmp_path):
    assert tab_settings.read_settings("", str(tmp_path / "nowhere")) == {
        "ok": False,
        "error": "file_not_found",
        "files": [],
    }


def test_refuses_a_file_past_the_cap(folder, monkeypatch):
    monkeypatch.setattr(tab_settings, "MAX_BYTES", 8)

    read = tab_settings.read_settings("", str(folder))

    assert read["ok"] is False and read["error"] == "too_large" and "text" not in read


def test_never_follows_a_link_put_where_the_live_file_was(folder, tmp_path):
    (folder / "settings.json").unlink()
    (folder / "settings.json").symlink_to(tmp_path / "outside.json")

    read = tab_settings.read_settings("settings.json", str(folder))

    assert read["error"] == "not_listed"
    assert "settings.json" not in [f["name"] for f in read["files"]]


def test_says_a_file_that_is_not_text_is_unreadable(folder):
    (folder / "settings.json").write_bytes(b"\xff\xfe\x00{")

    read = tab_settings.read_settings("", str(folder))

    assert read["ok"] is False and read["error"] == "unreadable"


def test_finds_the_folder_under_the_loader_home():
    assert tab_settings.settings_folder({"DECKY_HOME": "/home/deck/homebrew"}) == "/home/deck/homebrew/settings/TabMaster"
    assert tab_settings.settings_folder({}).endswith(os.path.join("homebrew", "settings", "TabMaster"))


@pytest.mark.parametrize(
    "call",
    [
        lambda m: m.read_tab_settings({"name": "settings-2026-01-01.json"}),
        lambda m: m.read_tab_settings(name="settings-2026-01-01.json"),
        lambda m: m.read_tab_settings("settings-2026-01-01.json"),
    ],
)
def test_the_method_takes_the_name_in_each_form_a_call_arrives_in(folder, monkeypatch, call):
    monkeypatch.setenv("DECKY_HOME", str(folder.parent.parent))

    read = asyncio.run(call(EditionMethods()))

    assert read["name"] == "settings-2026-01-01.json"


def test_the_method_reads_the_live_file_without_arguments(folder, monkeypatch):
    monkeypatch.setenv("DECKY_HOME", str(folder.parent.parent))

    assert asyncio.run(EditionMethods().read_tab_settings())["name"] == "settings.json"
