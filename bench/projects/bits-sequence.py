"""Held-out behavior checks for the sequence and width fixes."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path.cwd()))
from boltons.mathutils import Bits


class Sequence(unittest.TestCase):
    def test_indices(self):
        for value in ("", "1", "0", "10011", "01010100", "0010001111111111"):
            bits = Bits(value)
            for i in range(-len(value), len(value)):
                self.assertIs(bits[i], value[i] == "1")
            for i in (-len(value) - 1, len(value), -1000, 1000):
                with self.assertRaises(IndexError):
                    bits[i]
            if value:
                self.assertEqual(bits[::-1], Bits(value[::-1]))
                self.assertEqual(bits[1:-1], Bits(value[1:-1]))
            with self.assertRaises(TypeError):
                bits["1"]

    def test_width(self):
        for constructor in (Bits, Bits.from_int):
            for width in (0, 1, 3, 8, 23, 65):
                capacity = 2**width
                for value in (0, capacity // 2, capacity - 1):
                    obj = constructor(value, width)
                    self.assertEqual((len(obj), obj.as_int()), (width, value))
                for value in (-1, capacity, capacity + 13):
                    with self.assertRaises(ValueError):
                        constructor(value, width)
            with self.assertRaises(ValueError):
                constructor(0, -1)
            for value in (0, 1, 2, 511, 1024):
                self.assertEqual(len(constructor(value)), max(1, value.bit_length()))


if __name__ == "__main__":
    unittest.main()
