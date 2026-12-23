"""The client's update channel, read from the install's `package/beta`."""
import client_channel as cc


def _install(tmp_path, monkeypatch, beta=None):
    package = tmp_path / "Steam" / "package"
    package.mkdir(parents=True)
    if beta is not None:
        (package / "beta").write_text(beta, encoding="utf-8")
    monkeypatch.setattr(cc, "_steam_install_candidates", lambda: [str(tmp_path / "none"), str(tmp_path / "Steam")])


def test_names_the_beta_the_client_joined(tmp_path, monkeypatch):
    _install(tmp_path, monkeypatch, "steamdeck_publicbeta\n")
    assert cc.read_client_channel() == {"supported": True, "beta": "steamdeck_publicbeta"}


def test_reads_no_beta_for_the_stable_client(tmp_path, monkeypatch):
    _install(tmp_path, monkeypatch)
    assert cc.read_client_channel() == {"supported": True, "beta": None}
    (tmp_path / "Steam" / "package" / "beta").write_text("  \n", encoding="utf-8")
    assert cc.read_client_channel() == {"supported": True, "beta": None}


def test_is_unsupported_without_an_install(tmp_path, monkeypatch):
    monkeypatch.setattr(cc, "_steam_install_candidates", lambda: [str(tmp_path / "none")])
    assert cc.read_client_channel() == {"supported": False}
