"""Unit tests for the backend's probes: the theme folders, the display and the performance readings."""


def _make_theme(themes_dir, folder, active, name=None):
    import os as _os
    import json as _json
    d = _os.path.join(themes_dir, folder)
    _os.makedirs(d, exist_ok=True)
    if name is not None:
        with open(_os.path.join(d, "theme.json"), "w", encoding="utf-8") as f:
            _json.dump({"name": name}, f)
    with open(_os.path.join(d, "config_USER.json"), "w", encoding="utf-8") as f:
        _json.dump({"active": active}, f)


def test_read_css_loader_themes(tmp_path, monkeypatch):
    from css_themes import read_css_loader_themes
    themes = tmp_path / "themes"
    themes.mkdir()
    _make_theme(str(themes), "Clean Gameview", True, name="Clean Gameview")
    _make_theme(str(themes), "MoreRound", True, name="More Round")
    _make_theme(str(themes), "Disabled Theme", False, name="Disabled")
    _make_theme(str(themes), "NoNameFolder", True)
    (themes / "Default.profile").mkdir()
    monkeypatch.setenv("DECKY_HOME", str(tmp_path))
    out = read_css_loader_themes()
    assert out["active"] == ["Clean Gameview", "More Round", "NoNameFolder"]
    assert out["installed"] == 4


def test_read_css_loader_themes_missing_dir(tmp_path, monkeypatch):
    from css_themes import read_css_loader_themes
    monkeypatch.setenv("DECKY_HOME", str(tmp_path / "nope"))
    assert read_css_loader_themes() == {"active": [], "installed": 0}


def _make_connector(root, name, status):
    d = root / name
    d.mkdir()
    (d / "status").write_text(status + "\n", encoding="utf-8")


def test_read_display_state_external_connector(tmp_path):
    from display_state import read_display_state
    _make_connector(tmp_path, "card0-eDP-1", "connected")
    _make_connector(tmp_path, "card0-DP-1", "connected")
    _make_connector(tmp_path, "card0-Writeback-1", "unknown")
    out = read_display_state(str(tmp_path))
    assert out == {"external": True, "supported": True}


def test_read_display_state_internal_only(tmp_path):
    from display_state import read_display_state
    _make_connector(tmp_path, "card0-eDP-1", "connected")
    _make_connector(tmp_path, "card0-DP-1", "disconnected")
    out = read_display_state(str(tmp_path))
    assert out == {"external": False, "supported": True}


def test_read_display_state_unsupported_when_nothing_detectable(tmp_path, monkeypatch):
    import display_state
    monkeypatch.setattr(display_state.platform, "system", lambda: "Linux")
    out = display_state.read_display_state(str(tmp_path / "nope"))
    assert out == {"external": False, "supported": False}


def test_read_display_state_monitor_count_fallback(tmp_path, monkeypatch):
    import display_state
    monkeypatch.setattr(display_state.platform, "system", lambda: "Windows")
    monkeypatch.setattr(display_state, "_monitors_windows", lambda: True)
    out = display_state.read_display_state(str(tmp_path / "nope"))
    assert out == {"external": True, "supported": True}


def test_perf_cpu_percent_math():
    from perf_probe import _parse_cpu_line, _cpu_percent
    a = _parse_cpu_line("cpu 100 0 50 800 50 0 0 0 0 0")
    b = _parse_cpu_line("cpu 200 0 100 850 100 0 0 0 0 0")
    assert _cpu_percent(a, b) == 60.0
    assert _cpu_percent(a, a) is None


def test_perf_read_mem_available_percent(tmp_path):
    from perf_probe import read_mem_available_percent
    p = tmp_path / "meminfo"
    p.write_text("MemTotal:       1000 kB\nMemFree:        100 kB\nMemAvailable:   250 kB\n", encoding="utf-8")
    assert read_mem_available_percent(str(p)) == 25.0


def test_perf_snapshot_linux_proc_absent_is_unsupported(tmp_path, monkeypatch):
    import perf_probe
    monkeypatch.setattr(perf_probe, "psutil", None)
    monkeypatch.setattr(perf_probe.platform, "system", lambda: "Linux")
    out = perf_probe.read_perf_snapshot(str(tmp_path / "nostat"), str(tmp_path / "nomem"))
    assert out == {"cpuPercent": None, "memAvailablePercent": None, "supported": False}
