"""The backend's entry under the loader: the methods it offers, the forms a call's arguments
arrive in, the folders it names and the start and unload."""
import asyncio
import hashlib
import inspect
import json
import os
import sys
import types
from pathlib import Path

import pytest

sys.modules.setdefault("decky", types.ModuleType("decky"))

import main  # noqa: E402
from deck_shelves_backend.methods import RENDERER_METHODS  # noqa: E402
from edition_methods import EDITION_METHODS, EditionMethods  # noqa: E402
from loader_place import LoaderPlace  # noqa: E402

CORE = {
    "get_settings", "set_settings", "was_settings_recovered", "reset_settings", "keep_account_salt",
    "list_backups", "create_backup", "create_safety_snapshot", "restore_backup", "delete_backup",
    "clear_backups", "export_backup", "import_backup", "export_settings", "write_json_file",
    "read_json_file", "default_folder", "pictures_folder", "save_picture", "read_image", "system_info",
    "hardware_info", "earlier_import_marker", "earlier_settings", "import_earlier_settings",
    "list_folder", "request", "core_version", "data_status", "data_protocol", "data_sizes", "data_recovery",
    "export_full_backup", "inspect_full_backup", "import_full_backup", "erase_all_data", "data_call",
}
EDITION = {
    "get_css_loader_themes", "get_display_state", "get_device_identity", "get_library_locations",
    "get_perf_snapshot", "get_bluetooth_state", "get_audio_state", "read_tab_settings",
    "get_shortcut_tags", "download_release", "get_wishlist", "log_line", "plugin_version",
    "get_client_channel", "get_player_count",
}
LOADER_HOOKS = {"_main", "_unload", "_uninstall", "_migration"}
SALT = "0123456789abcdef0123456789abcdef"


class Lines(list):
    def __getattr__(self, level):
        return lambda message: self.append((level, message))


@pytest.fixture
def place(monkeypatch, tmp_path):
    """A home with the folder the loader gives the plugin, and a logger that keeps its lines."""
    home = tmp_path / "home"
    own = home / "homebrew" / "settings" / "deck-shelves"
    own.mkdir(parents=True)
    canonical = home / "data" / "deck-shelves"
    lines = Lines()
    monkeypatch.setenv("HOME", str(home))
    monkeypatch.setenv("DECK_SHELVES_SETTINGS_DIR", str(canonical))
    monkeypatch.delenv("DECKY_PLUGIN_SETTINGS_DIR", raising=False)
    monkeypatch.delenv("DECKY_PLUGIN_RUNTIME_DIR", raising=False)
    monkeypatch.setattr(main.decky, "DECKY_PLUGIN_SETTINGS_DIR", str(own), raising=False)
    monkeypatch.setattr(main.decky, "logger", lines, raising=False)
    main.backend.cache_clear()
    main._forms_seen.clear()
    yield types.SimpleNamespace(home=home, own=own, canonical=canonical, lines=lines)
    main.backend.cache_clear()


def run(call):
    return asyncio.run(call)


def record(folder, state, rev):
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "settings.json").write_text(json.dumps({"state": state, "rev": rev, "updatedAt": 1.0}))


def hashes(*folders):
    """Every file under the folders but this line's own, by content."""
    found = {}
    for folder in folders:
        for root, dirs, names in os.walk(folder):
            dirs[:] = [d for d in dirs if d != "core"]
            for name in names:
                path = os.path.join(root, name)
                with open(path, "rb") as file:
                    found[path] = hashlib.sha256(file.read()).hexdigest()
    return found


def test_the_plugin_offers_the_cores_methods_and_the_editions_own():
    offered = {
        name for name, _ in inspect.getmembers(main.Plugin, inspect.iscoroutinefunction)
        if not name.startswith("_")
    }
    assert offered == CORE | EDITION


def test_every_method_the_core_offers_the_renderer_is_one_the_edition_names():
    assert set(RENDERER_METHODS) == set(main.CORE_METHODS) == CORE
    assert len(main.CORE_METHODS) == len(CORE)


def test_each_method_of_the_editions_own_has_a_kind_the_core_knows():
    own = {
        name for name, _ in inspect.getmembers(EditionMethods, inspect.iscoroutinefunction)
        if not name.startswith("_")
    }
    assert set(EDITION_METHODS) == own == EDITION
    assert set(EDITION_METHODS.values()) <= set(RENDERER_METHODS.values())


def test_only_these_of_the_editions_own_do_more_than_read():
    more = {name: kind for name, kind in EDITION_METHODS.items() if kind != "read"}
    assert more == {
        "read_tab_settings": "files", "download_release": "network",
        "get_wishlist": "network", "get_player_count": "network", "log_line": "write",
    }


def test_the_plugin_class_holds_nothing_private_but_the_loaders_hooks():
    private = {name for name in dir(main.Plugin) if name.startswith("_") and not name.startswith("__")}
    assert private == LOADER_HOOKS


def test_a_call_reaches_the_core_the_same_in_every_form_it_arrives_in(place):
    plugin = main.Plugin()
    shelf = {"id": "a", "title": "First", "source": {"type": "tab", "tab": "all"}}
    assert run(plugin.set_settings({"settings": {"enabled": True, "shelves": [shelf]}})) is True
    as_dictionary = run(plugin.get_settings({}))
    assert run(plugin.set_settings(settings={"enabled": False, "shelves": [shelf]})) is True
    as_keywords = run(plugin.get_settings())
    assert as_dictionary["enabled"] is True and as_keywords["enabled"] is False
    assert [s["id"] for s in as_keywords["shelves"]] == ["a"]


def test_a_name_the_core_does_not_take_never_reaches_it(place):
    plugin = main.Plugin()
    assert run(plugin.set_settings({"settings": {"enabled": True}, "unknown": 1})) is True
    assert run(plugin.keep_account_salt({"salt": SALT, "folder": "/"})) == {"salt": SALT}


def test_a_save_carries_its_origin_so_the_core_refuses_one_that_arrives_late(place):
    plugin = main.Plugin()
    newer = {"settings": {"enabled": True}, "origin": {"session": "s", "order": 2}}
    older = {"settings": {"enabled": False}, "origin": {"session": "s", "order": 1}}
    assert run(plugin.set_settings(newer)) is True
    assert run(plugin.set_settings(older)) is False
    assert run(plugin.get_settings())["enabled"] is True


def test_each_form_is_logged_the_first_time_it_arrives(place):
    plugin = main.Plugin()
    run(plugin.get_settings())
    run(plugin.get_settings({}))
    run(plugin.get_settings({}))
    run(plugin.set_settings(settings={"enabled": True}))
    forms = [message.rsplit(" as ", 1)[1] for _, message in place.lines if "arrived as" in message]
    assert forms == ["nothing", "one positional dictionary", "keywords"]


def test_the_cores_files_live_in_a_folder_of_their_own_inside_the_plugins_with_a_shared_copy(place):
    plugin = main.Plugin()
    run(plugin._main())
    _, store = main.backend()
    assert store.folders.primary == str(place.own / "core")
    assert store.folders.shared == str(place.canonical / "core")
    record = (place.own / "core" / "settings.json").read_bytes()
    assert (place.canonical / "core" / "settings.json").read_bytes() == record
    assert any("loaded on Python" in message for _, message in place.lines)


def test_nothing_the_3_4_line_keeps_is_touched_by_a_start_a_save_a_backup_or_an_unload(place):
    fallback = place.home / ".config" / "decky-loader" / "settings" / "deck-shelves"
    record(place.own, {"enabled": True, "shelves": [{"id": "own", "title": "Own"}]}, rev=5)
    record(place.canonical, {"enabled": True, "shelves": [{"id": "newest", "title": "Newest"}]}, rev=7)
    record(fallback, {"enabled": False, "shelves": []}, rev=2)
    (place.own / "settings.json.bak").write_text(json.dumps({"state": {"enabled": False}, "rev": 4}))
    (place.own / "account.json").write_text(json.dumps({"salt": SALT}))
    (place.own / "backups").mkdir()
    (place.own / "backups" / "settings-20261101-120000.json").write_text(
        json.dumps({"state": {"enabled": True, "shelves": []}, "rev": 3})
    )
    before = hashes(place.own, place.canonical, fallback)

    plugin = main.Plugin()
    run(plugin._main())
    imported = run(plugin.get_settings())
    assert [shelf["id"] for shelf in imported["shelves"]] == ["newest"]
    assert run(plugin.keep_account_salt({"salt": ""})) == {"salt": SALT}
    assert run(plugin.set_settings({"settings": {**imported, "enabled": False}})) is True
    run(plugin.create_backup())
    run(plugin._unload())

    assert hashes(place.own, place.canonical, fallback) == before
    kept = json.loads((place.own / "core" / "settings.json").read_text())
    assert kept["state"]["enabled"] is False
    assert json.loads((place.canonical / "core" / "settings.json").read_text()) == kept


def test_the_place_names_the_loaders_folder_and_the_3_4_lines_fallback(place, monkeypatch):
    fallback = str(place.home / ".config" / "decky-loader" / "settings" / "deck-shelves")
    named = LoaderPlace(types.SimpleNamespace(DECKY_PLUGIN_SETTINGS_DIR="/loader/folder", logger=place.lines))
    assert named.settings_folder() == "/loader/folder"
    assert named.earlier_folders() == ["/loader/folder", fallback]
    assert named.shared_folder_allowed() is True

    monkeypatch.setenv("DECKY_PLUGIN_SETTINGS_DIR", "/from/the/environment")
    assert named.settings_folder() == "/from/the/environment"
    monkeypatch.delenv("DECKY_PLUGIN_SETTINGS_DIR")

    unnamed = LoaderPlace(types.SimpleNamespace(logger=place.lines))
    assert unnamed.settings_folder() == fallback
    assert unnamed.earlier_folders() == [fallback]


def test_the_place_names_the_loaders_data_folder_and_the_plugins_installation(place, monkeypatch):
    loader = types.SimpleNamespace(DECKY_PLUGIN_RUNTIME_DIR="/loader/data", logger=place.lines)
    named = LoaderPlace(loader, "/loader/plugins/deck-shelves")
    assert named.data_folder() == "/loader/data"
    assert named.installation_folder() == "/loader/plugins/deck-shelves"

    monkeypatch.setenv("DECKY_PLUGIN_RUNTIME_DIR", "/from/the/environment")
    assert named.data_folder() == "/from/the/environment"
    monkeypatch.delenv("DECKY_PLUGIN_RUNTIME_DIR")

    unnamed = LoaderPlace(types.SimpleNamespace(logger=place.lines))
    assert unnamed.data_folder() == ""
    assert unnamed.installation_folder() == ""


def test_the_core_keeps_its_restore_points_in_the_loaders_data_folder(place, monkeypatch):
    assert run(main.Plugin().data_status()) == {"on": False, "reason": "no-folder"}

    data = place.home / "homebrew" / "data" / "deck-shelves"
    monkeypatch.setattr(main.decky, "DECKY_PLUGIN_RUNTIME_DIR", str(data), raising=False)
    main.backend.cache_clear()
    plugin = main.Plugin()
    run(plugin._main())
    assert run(plugin.data_status()) == {"on": True, "reason": ""}
    assert run(plugin.data_protocol())["ok"] is True
    run(plugin._unload())


def test_a_data_folder_inside_the_plugins_installation_is_refused(place, monkeypatch):
    inside = Path(main.__file__).parent / "data"
    monkeypatch.setattr(main.decky, "DECKY_PLUGIN_RUNTIME_DIR", str(inside), raising=False)
    main.backend.cache_clear()
    assert run(main.Plugin().data_status()) == {"on": False, "reason": "inside-installation"}
    assert not inside.exists()


def test_the_start_line_names_the_installed_version(place):
    version = json.loads((Path(main.__file__).parent / "package.json").read_text())["version"]
    run(main.Plugin()._main())
    assert any(f"Deck Shelves backend {version} loaded on Python" in message for _, message in place.lines)
    run(main.Plugin()._unload())


def test_a_renderer_line_lands_in_the_plugins_log_as_one_printable_line(place, monkeypatch):
    import edition_methods
    monkeypatch.setattr(edition_methods, "logger", place.lines)
    monkeypatch.setattr(edition_methods, "_renderer_lines", {})
    plugin = main.Plugin()
    assert run(plugin.log_line({"level": "warn", "text": "a shelf stopped\nnext"})) is True
    assert run(plugin.log_line("info", "start: core started")) is True
    assert run(plugin.log_line({"level": "trace", "text": "dropped"})) is False
    assert run(plugin.log_line({"level": "error", "text": 42})) is False
    run(plugin.log_line({"level": "error", "text": "x" * 1000}))
    assert place.lines[:2] == [
        ("warning", "Deck Shelves renderer: a shelf stopped next"),
        ("info", "Deck Shelves renderer: start: core started"),
    ]
    assert len(place.lines[2][1]) == len("Deck Shelves renderer: ") + 400


def test_the_renderers_lines_stop_at_a_bound_while_the_backend_runs(place, monkeypatch):
    import edition_methods
    monkeypatch.setattr(edition_methods, "logger", place.lines)
    monkeypatch.setattr(edition_methods, "_renderer_lines", {})
    plugin = main.Plugin()
    kept = [run(plugin.log_line({"level": "info", "text": f"line {n}"})) for n in range(305)]
    assert kept.count(True) == 300
    assert len(place.lines) == 300


def test_the_renderers_debug_lines_land_marked_with_a_bound_of_their_own(place, monkeypatch):
    import edition_methods
    monkeypatch.setattr(edition_methods, "logger", place.lines)
    monkeypatch.setattr(edition_methods, "_renderer_lines", {})
    monkeypatch.setattr(edition_methods, "_RENDERER_LINES", {"debug": 5, "others": 300})
    plugin = main.Plugin()
    kept = [run(plugin.log_line({"level": "debug", "text": f"line {n}"})) for n in range(8)]
    assert kept.count(True) == 5
    assert place.lines[0] == ("info", "Deck Shelves renderer: debug: line 0")
    assert run(plugin.log_line({"level": "warn", "text": "still kept"})) is True


def test_the_place_logs_through_the_loaders_logger(place):
    host = LoaderPlace(types.SimpleNamespace(logger=place.lines))
    host.log("warning", "the shared copy was not written")
    host.log("error", "the write failed")
    assert place.lines == [("warning", "the shared copy was not written"), ("error", "the write failed")]


def test_out_of_the_plugins_folder_only_the_shared_copy_is_written(place):
    plugin = main.Plugin()
    run(plugin._main())
    run(plugin.set_settings({"settings": {"enabled": True}}))
    run(plugin._unload())
    written = [path.relative_to(place.canonical).as_posix() for path in place.canonical.rglob("*") if path.is_file()]
    assert written == ["core/settings.json"]
    assert ("info", "Deck Shelves backend unloaded") in place.lines


def test_an_install_the_loader_gives_another_folder_finds_the_settings_the_first_left(place, monkeypatch):
    plugin = main.Plugin()
    run(plugin._main())
    run(plugin.set_settings({"settings": {"enabled": True, "shelves": [{"id": "a", "title": "From the zip"}]}}))
    run(plugin._unload())
    # The store's install folder differs from the zip's only by the case of its name, which some file
    # systems fold; any other name stands for it here.
    monkeypatch.setattr(main.decky, "DECKY_PLUGIN_SETTINGS_DIR", str(place.own.with_name("deck-shelves-store")))
    main.backend.cache_clear()
    other = main.Plugin()
    run(other._main())
    assert [shelf["title"] for shelf in run(other.get_settings())["shelves"]] == ["From the zip"]


def test_the_renderer_reads_the_version_the_package_says(place, tmp_path):
    stamped = main.Plugin()
    (tmp_path / "package.json").write_text(json.dumps({"version": "3.4.2-test.20261204T1351Z"}))
    stamped.plugin_folder = str(tmp_path)
    assert run(stamped.plugin_version()) == "3.4.2-test.20261204T1351Z"
    assert run(stamped.plugin_version({})) == "3.4.2-test.20261204T1351Z"
    stamped.plugin_folder = str(tmp_path / "gone")
    assert run(stamped.plugin_version()) == ""


def test_the_plugin_reads_the_installed_version_beside_main_py(place, monkeypatch):
    from release_download import installed_version
    version = json.loads((Path(main.__file__).parent / "package.json").read_text())["version"]
    assert installed_version(main.Plugin.plugin_folder) == version

    def no_download(*args, **kwargs):
        raise AssertionError("must not download")

    import edition_methods
    monkeypatch.setattr(edition_methods, "_download_to", no_download)
    answer = run(main.Plugin().download_release({"version": version}))
    assert answer == {"ok": False, "error": "version_not_newer"}


def test_the_backend_names_the_core_it_runs_as_the_cores_package_does(place):
    core = Path(main.__file__).parent / "node_modules" / "@deck-shelves" / "core" / "package.json"
    assert run(main.Plugin().core_version()) == json.loads(core.read_text())["version"]
    assert run(main.Plugin().core_version({"ignored": True})) == run(main.Plugin().core_version())
