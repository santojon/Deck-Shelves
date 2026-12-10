"""The edition's logger: the loader's when its module is present, one on stderr otherwise."""
import importlib
import logging
import sys
import types

import pytest


@pytest.fixture
def isolated():
    """Save and restore the modules this test swaps, so nothing leaks into the rest of the suite."""
    saved = {k: sys.modules.get(k) for k in ("decky", "plugin_host")}
    yield
    for k, v in saved.items():
        if v is None:
            sys.modules.pop(k, None)
        else:
            sys.modules[k] = v


def _fresh(loader):
    """Re-import plugin_host with `decky` present (a module) or absent (None)."""
    sys.modules.pop("plugin_host", None)
    if loader is None:
        sys.modules.pop("decky", None)
    else:
        sys.modules["decky"] = loader
    return importlib.import_module("plugin_host")


def test_without_the_loader_it_logs_to_stderr(isolated):
    ph = _fresh(None)
    assert isinstance(ph.logger, logging.Logger)
    ph.logger.info("does not raise")


def test_loader_logger_is_reused_when_present(isolated):
    mock = types.ModuleType("decky")
    sentinel = object()
    mock.logger = sentinel
    ph = _fresh(mock)
    assert ph.logger is sentinel

