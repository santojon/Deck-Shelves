"""Makes the backend modules (src/backend/), the core's backend package among them, importable by
their bare module name in tests, matching how main.py resolves them at runtime (see the sys.path
splice at the top of main.py)."""
import os
import sys

_BACKEND = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend")
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

# Loaded now, so a copy an earlier build left in py_modules/ never stands in for it.
import deck_shelves_backend.methods  # noqa: E402,F401
