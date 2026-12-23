"""The client's update channel: the install names the beta the user joined in `package/beta`, and
the stable client has no such file."""
import os
from typing import Any, Dict, Optional

from paths import _steam_install_candidates


def _beta_in(package: str) -> Optional[str]:
    try:
        with open(os.path.join(package, "beta"), encoding="utf-8") as f:
            return f.read().strip() or None
    except OSError:
        return None


def read_client_channel() -> Dict[str, Any]:
    """The beta of the first install found, or none for the stable client; unsupported without
    an install."""
    for root in _steam_install_candidates():
        package = os.path.join(root, "package")
        if os.path.isdir(package):
            return {"supported": True, "beta": _beta_in(package)}
    return {"supported": False}
