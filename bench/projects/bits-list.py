"""Compare BarrelList behavior directly with Python lists."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path.cwd()))
from boltons.listutils import BarrelList


def make(values, split):
    result = BarrelList(values)
    if split:
        result.lists[:] = [values[:2], values[2:4], values[4:]]
    return result


class ListBehavior(unittest.TestCase):
    def test_sort(self):
        rows = [(3, "b"), (1, "z"), (2, "k"), (1, "a"), (3, "s"), (1, "e")]
        by_group = lambda row: row[0]
        for split in (True, False):
            for options in ({}, {"reverse": True}, {"key": by_group},
                            {"key": by_group, "reverse": True}):
                actual = make(rows, split)
                expected = sorted(rows, **options)
                self.assertIsNone(actual.sort(**options))
                self.assertEqual(list(actual), expected)
                actual.append((4, "p"))
                self.assertEqual(actual.pop(), (4, "p"))
                self.assertEqual(list(actual), expected)
            with self.assertRaises(TypeError):
                make(rows, split).sort(by_group)
        empty = BarrelList()
        self.assertIsNone(empty.sort(reverse=True))
        self.assertEqual(list(empty), [])

    def test_index(self):
        data = [8, 1, 8, 2, 8, 3, 8]
        for split in (True, False):
            actual = make(data, split)
            for value in (8, 2, 3, 9):
                for bounds in ((), (1,), (-3,), (2, 4), (3, 4), (-6, -2),
                               (-99, 99), (99,), (4, 4), (3, 1), (0, -99)):
                    try:
                        expected = data.index(value, *bounds)
                    except ValueError:
                        with self.assertRaises(ValueError):
                            actual.index(value, *bounds)
                    else:
                        self.assertEqual(actual.index(value, *bounds), expected)
            self.assertEqual(list(actual), data)
        with self.assertRaises(ValueError):
            BarrelList().index(0, -3, 9)


if __name__ == "__main__":
    unittest.main()
