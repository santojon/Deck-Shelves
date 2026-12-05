"""The data library in the data folder the place gives: restore points that hold every dataset the
core keeps, and the full backup file. The keeper is imported only once `data_place` found the
library's backend package."""

from .place import DataPlace, data_place

__all__ = ["DataPlace", "data_place"]
