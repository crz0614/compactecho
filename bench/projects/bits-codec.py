"""Held-out behavior checks for the zero-width conversion fixes."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path.cwd()))
from boltons.mathutils import Bits


class Codec(unittest.TestCase):
    def test_encode(self):
        for bits in (Bits(""), Bits([]), Bits(0, 0), Bits("101")[2:2]):
            self.assertEqual(len(bits), 0)
            for value, expected in (
                (bits.as_bin(), ""), (bits.as_hex(), ""),
                (bits.as_list(), []), (bits.as_bytes(), b""),
            ):
                self.assertIs(type(value), type(expected))
                self.assertEqual(value, expected)
        for text, hexstr in (("0", "00"), ("00001", "01"), ("11111", "1F"), ("000000001", "0001")):
            bits = Bits(text)
            self.assertEqual(bits.as_bin(), text)
            self.assertEqual(bits.as_hex(), hexstr)
            self.assertEqual(bits.as_list(), [v == "1" for v in text])
            self.assertEqual(bits.as_bytes(), bytes.fromhex(hexstr))

    def test_decode(self):
        for value in ("", b"", "0x", b"0x"):
            bits = Bits.from_hex(value)
            self.assertEqual((len(bits), bits.as_int()), (0, 0))
        for value in (b"", b"\x00", b"\x00\x7f", b"\x00\x01\xff"):
            bits = Bits.from_bytes(value)
            self.assertEqual(len(bits), len(value) * 8)
            self.assertEqual(bits.as_int(), int.from_bytes(value, "big"))
        for value in ("0", "0x0", b"0x0", "000", "0x00fe", b"00fe"):
            bits = Bits.from_hex(value)
            text = value.decode() if isinstance(value, bytes) else value
            self.assertEqual((len(bits), bits.as_int()), (len(text.removeprefix("0x")) * 4, int(value, 16)))
        for invalid in ("zz", "0x4X", b"0xq"):
            with self.assertRaises(ValueError):
                Bits.from_hex(invalid)


if __name__ == "__main__":
    unittest.main()
