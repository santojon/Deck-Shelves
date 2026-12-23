"""Tests for the OS-dispatched Chromium cookie decryption in edition_methods.py — verifies
each platform branch and that everything is fail-soft (never raises, returns ''
so callers fall back to the public/unauthenticated path)."""
import os
import shutil
import subprocess
import sys
import types as pytypes

import pytest

decky_mock = pytypes.ModuleType("decky")
decky_mock.logger = pytypes.SimpleNamespace(
    error=lambda *a, **kw: None, info=lambda *a, **kw: None, warning=lambda *a, **kw: None)
decky_mock.DECKY_PLUGIN_SETTINGS_DIR = "/tmp/test-deck-shelves-settings"
sys.modules["decky"] = decky_mock

import edition_methods  # noqa: E402
import steam_session  # noqa: E402

decrypt = edition_methods._decrypt_chromium_cookie


def test_non_v10_value_passthrough():
    assert decrypt(b"plain-value") == "plain-value"
    assert decrypt(b"") == ""


def test_windows_gcm_dispatch(monkeypatch):
    monkeypatch.setattr(edition_methods.sys, "platform", "win32")
    ev = b"v10" + b"N" * 12 + b"C" * 10 + b"T" * 16
    monkeypatch.setattr(edition_methods, "_windows_aes_key", lambda: b"")
    assert decrypt(ev) == ""
    seen = {}
    def fake_gcm(key, nonce, ct, tag):
        seen.update(key=key, nonce=nonce, ct=ct, tag=tag)
        return b"WIN_DECRYPTED"
    monkeypatch.setattr(edition_methods, "_windows_aes_key", lambda: b"k" * 32)
    monkeypatch.setattr(edition_methods, "bcrypt_aes_gcm_decrypt", fake_gcm)
    assert decrypt(ev) == "WIN_DECRYPTED"
    assert seen["nonce"] == b"N" * 12 and seen["ct"] == b"C" * 10 and seen["tag"] == b"T" * 16


def test_windows_short_value_is_safe(monkeypatch):
    monkeypatch.setattr(edition_methods.sys, "platform", "win32")
    assert decrypt(b"v10tooShort") == ""


def test_linux_uses_cbc_with_peanuts_key(monkeypatch):
    monkeypatch.setattr(edition_methods.sys, "platform", "linux")
    seen = {}
    def fake_cbc(password, iterations, body):
        seen.update(password=password, iterations=iterations, body=body)
        return "LINUX_DECRYPTED"
    monkeypatch.setattr(edition_methods, "aes_128_cbc", fake_cbc)
    assert decrypt(b"v10cipher") == "LINUX_DECRYPTED"
    assert seen == {"password": b"peanuts", "iterations": 1, "body": b"cipher"}


def test_macos_uses_keychain_key_or_falls_back(monkeypatch):
    monkeypatch.setattr(edition_methods.sys, "platform", "darwin")
    monkeypatch.setattr(edition_methods, "macos_safe_storage_password", lambda: None)
    assert decrypt(b"v10cipher") == ""
    monkeypatch.setattr(edition_methods, "macos_safe_storage_password", lambda: b"pw")
    monkeypatch.setattr(edition_methods, "aes_128_cbc", lambda p, i, b: f"MAC {p.decode()} {i}")
    assert decrypt(b"v10cipher") == "MAC pw 1003"


def test_the_keychain_is_asked_only_for_steams_web_views_items(monkeypatch):
    asked = []
    def security(args, **kwargs):
        asked.append(args[-1])
        return subprocess.CompletedProcess(args, 44, b"", b"")
    monkeypatch.setattr(steam_session, "_sp_run", security)
    assert steam_session.macos_safe_storage_password() is None
    assert asked == ["Steam Safe Storage", "Chromium Safe Storage"]


def test_neither_the_password_nor_the_key_is_on_the_command_line(monkeypatch):
    seen = {}
    def openssl(args, **kwargs):
        fd = int(args[args.index("-pass") + 1].removeprefix("fd:"))
        seen.update(args=args, fds=kwargs["pass_fds"], password=os.read(fd, 64), body=kwargs["input"])
        return subprocess.CompletedProcess(args, 0, b"76561198000000042%7C%7Ctoken" + b"\x04" * 4, b"")
    monkeypatch.setattr(steam_session, "_sp_run", openssl)
    assert steam_session.aes_128_cbc(b"peanuts", 1, b"cipher") == "76561198000000042%7C%7Ctoken"
    key = edition_methods.hashlib.pbkdf2_hmac("sha1", b"peanuts", b"saltysalt", 1, 16).hex()
    assert not any("peanuts" in a or key in a for a in seen["args"])
    assert seen["password"] == b"peanuts" and seen["body"] == b"cipher" and len(seen["fds"]) == 1
    assert "-K" not in seen["args"]


def test_a_failing_openssl_gives_nothing(monkeypatch):
    monkeypatch.setattr(steam_session, "_sp_run", lambda args, **kw: subprocess.CompletedProcess(args, 1, b"x", b"bad"))
    assert steam_session.aes_128_cbc(b"peanuts", 1, b"cipher") == ""


def _openssl_takes_a_salt_length() -> bool:
    found = shutil.which("openssl")
    helped = subprocess.run([found, "enc", "-help"], capture_output=True, text=True) if found else None
    return helped is not None and "-saltlen" in helped.stderr + helped.stdout


# The system's openssl decrypts only from 3.2 on, the first with -saltlen; older ones skip this.
@pytest.mark.skipif(not _openssl_takes_a_salt_length(), reason="openssl without -saltlen")
def test_the_systems_openssl_decrypts_a_value_the_chromium_way():
    key = edition_methods.hashlib.pbkdf2_hmac("sha1", b"peanuts", b"saltysalt", 1, 16)
    value = b"76561198000000042%7C%7CeyJhbGciOi.payload.sig"
    encrypted = subprocess.run(
        ["openssl", "enc", "-aes-128-cbc", "-K", key.hex(), "-iv", (b" " * 16).hex()],
        input=value, capture_output=True, check=True).stdout
    assert steam_session.aes_128_cbc(b"peanuts", 1, encrypted) == value.decode()


def test_redact_secrets_strips_tokens():
    leaked = "<urlopen error https://api.steampowered.com/x?cc=us&access_token=eyJABC.def-GHI>"
    out = edition_methods._redact_secrets(leaked)
    assert "eyJABC.def-GHI" not in out
    assert "access_token=REDACTED" in out
    assert edition_methods._redact_secrets("HTTP 500 timeout") == "HTTP 500 timeout"


def test_decrypt_is_fail_soft(monkeypatch):
    monkeypatch.setattr(edition_methods.sys, "platform", "linux")
    def boom(password, iterations, body):
        raise RuntimeError("openssl exploded")
    monkeypatch.setattr(edition_methods, "aes_128_cbc", boom)
    assert decrypt(b"v10cipher") == ""


def _cookie_store(root, rows):
    import sqlite3
    folder = root / "config" / "htmlcache" / "Default"
    folder.mkdir(parents=True)
    con = sqlite3.connect(folder / "Cookies")
    con.execute("CREATE TABLE cookies (name TEXT, host_key TEXT, encrypted_value BLOB)")
    # As in the client's own store: an index that would hand rows over by host, not by age.
    con.execute("CREATE UNIQUE INDEX cookies_unique_index ON cookies (host_key, name)")
    con.executemany("INSERT INTO cookies VALUES (?, ?, ?)", rows)
    con.commit()
    con.close()


SESSION = "steamLoginSecure"


def test_the_session_cookie_comes_from_the_first_store_that_holds_it(tmp_path, monkeypatch):
    missing, other_host, broken, other_cookie, holder = (
        tmp_path / n for n in ("missing", "other", "broken", "other-cookie", "holder"))
    _cookie_store(other_host, [(SESSION, ".example.com", b"elsewhere")])
    (broken / "config" / "htmlcache" / "Default").mkdir(parents=True)
    (broken / "config" / "htmlcache" / "Default" / "Cookies").write_bytes(b"not a database")
    _cookie_store(other_cookie, [("sessionid", "store.steampowered.com", b"not the session")])
    _cookie_store(holder, [(SESSION, ".steampowered.com", b"value-from-store")])
    roots = [str(r) for r in (missing, other_host, broken, other_cookie, holder)]
    monkeypatch.setattr(edition_methods, "_steam_install_candidates", lambda: roots)
    assert edition_methods._session_cookie() == "value-from-store"
    monkeypatch.setattr(edition_methods, "_steam_install_candidates", lambda: roots[:4])
    assert edition_methods._session_cookie() == ""


def test_only_steams_own_hosts_hold_the_session_cookie_and_the_oldest_row_wins(tmp_path, monkeypatch):
    _cookie_store(tmp_path, [
        (SESSION, "steampowered.other.example", b"lookalike"),
        (SESSION, "store.steampowered.com.example", b"lookalike too"),
        (SESSION, "help.steampowered.com", b"another steam host"),
        (SESSION, "steamcommunity.com", b"community"),
        (SESSION, "store.steampowered.com", b"store"),
    ])
    monkeypatch.setattr(edition_methods, "_steam_install_candidates", lambda: [str(tmp_path)])
    assert edition_methods._session_cookie() == "community"


def test_the_windows_key_comes_from_the_first_local_state_that_unwraps(tmp_path, monkeypatch):
    import base64
    import json
    plain, wrapped = tmp_path / "plain", tmp_path / "wrapped"
    for root, raw in ((plain, b"RAWKEY"), (wrapped, b"DPAPIwrapped-key")):
        folder = root / "config" / "htmlcache"
        folder.mkdir(parents=True)
        state = {"os_crypt": {"encrypted_key": base64.b64encode(raw).decode()}}
        (folder / "Local State").write_text(json.dumps(state), encoding="utf-8")
    roots = [str(tmp_path / "none"), str(plain), str(wrapped)]
    monkeypatch.setattr(edition_methods, "_steam_install_candidates", lambda: roots)
    monkeypatch.setattr(edition_methods, "dpapi_unprotect", lambda data: b"KEY:" + data)
    assert edition_methods._windows_aes_key() == b"KEY:wrapped-key"
    monkeypatch.setattr(edition_methods, "dpapi_unprotect", lambda data: b"")
    assert edition_methods._windows_aes_key() == b""
