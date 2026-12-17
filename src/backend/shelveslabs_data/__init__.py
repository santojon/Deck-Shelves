"""The backend side of `@shelveslabs/data`: a store of files per folder, journaled commits, backup
files, and the operations over a whole folder (capture, snapshots, import, restore, reset, recovery
and history), as `data_*` methods a consumer's backend exposes to its renderer."""

# The npm package's version; `npm version` keeps the two equal.
__version__ = "0.1.0"

# Imported after the version, which the methods answer.
from .datasets import Dataset
from .history.segments import history_dataset
from .methods import PROTOCOL, DataMethods

__all__ = ["PROTOCOL", "DataMethods", "Dataset", "__version__", "history_dataset"]
