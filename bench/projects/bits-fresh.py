"""Independent strutils acceptance checks. Run from the source checkout."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path.cwd()))
from boltons.strutils import bytes2human, unwrap_text


class StringUtilities(unittest.TestCase):
    def test_units(self):
        self.assertEqual(bytes2human(0, 2), "0.00B")
        self.assertEqual(bytes2human(1023), "1023B")
        self.assertEqual(bytes2human(-1536, 1), "-1.5K")
        units = "BKMGTPEZY"
        for power, unit in enumerate(units[1:], 1):
            size = 1024 ** power
            self.assertEqual(bytes2human(size), "1" + unit)
            self.assertEqual(bytes2human(-size, 2), "-1.00" + unit)
            self.assertEqual(bytes2human(size // 2), "512" + units[power - 1])
        self.assertEqual(bytes2human(1024 ** 9), "1024Y")
        self.assertEqual(bytes2human(-3 * 1024 ** 8, 1), "-3.0Y")

    def test_paragraphs(self):
        text = "\n \t\n A  B \n C\n\n\n \t\nD\r\nE \n\n\n"
        self.assertEqual(unwrap_text(text), "A  B C\n\nD E")
        self.assertEqual(unwrap_text(text, ending=None), ["A  B C", "D E"])
        self.assertEqual(unwrap_text(text, ending=" / "), "A  B C / D E")
        self.assertEqual(unwrap_text(text, ending=""), "A  B CD E")
        self.assertEqual(unwrap_text("a\nb"), "a b")
        for blank in ("", "  ", "\n\n", "\n\t\r\n  \n"):
            self.assertEqual(unwrap_text(blank), "")
            self.assertEqual(unwrap_text(blank, ending=None), [])


if __name__ == "__main__":
    unittest.main()
