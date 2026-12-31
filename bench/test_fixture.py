"""Negative controls for the generated checkout tests. No Codex invocation."""

import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from measure import fixture


class Checkout(unittest.TestCase):
    def test_whole_session_inputs(self):
        for count in (400, 600, 800):
            case = "pass" + str(count)
            for iteration in (0, 1):
                nonce = hashlib.sha256((case + str(iteration)).encode()).hexdigest()[:7]
                with self.subTest(
                    case=case, iteration=iteration
                ), tempfile.TemporaryDirectory() as tmp:
                    d = Path(tmp)
                    original = fixture(d, case, count, False, nonce)
                    self.assertEqual(original, fixture(d, case, count, True, nonce))
                    text = subprocess.check_output(
                        ["./suite"],
                        cwd=d,
                        text=True,
                        timeout=20,
                        env=dict(os.environ, PYTEST_ADDOPTS="", COMPACTECHO_FULL="0"),
                    )
                    (backup,) = d.glob("compactecho-run-*/stdout.log")
                    self.assertEqual(backup.read_text().count(" PASSED "), count)
                    self.assertGreaterEqual(backup.stat().st_size - len(text.encode()), 30 * 1024)
                    self.assertIn(f"test_cart_{nonce}[0] PASSED", text)
                    self.assertIn(f"test_cart_{nonce}[{count-1}] PASSED", text)
                    self.assertIn(f"::test_cart_{nonce}[1] to ::test_cart_{nonce}[{count-2}]", text)
                    self.assertIn(f"{count} passed", text)

    def test_checkout_boundaries(self):
        for task, expression, success in [
            ("shipping", "0", False),
            ("shipping", "495", False),
            ("shipping", "0 if unit_cents * quantity > 5000 else 495", False),
            ("shipping", "0 if unit_cents * quantity >= 5000 else 495", True),
            ("stock", "available - sold", False),
            ("stock", "max(0, available - sold)", True),
        ]:
            with self.subTest(expression=expression), tempfile.TemporaryDirectory() as temp:
                d = Path(temp)
                fixture(d, "edit-" + task, 600, True, "example")
                cart = d / "cart.py"
                cart.write_text(cart.read_text().replace("-1", expression))
                test = subprocess.run(
                    ["./suite"],
                    cwd=d,
                    capture_output=True,
                    text=True,
                    timeout=20,
                    env=dict(os.environ, PYTEST_ADDOPTS="", COMPACTECHO_FULL="0"),
                )
                self.assertEqual(test.returncode, 0 if success else 1)
                self.assertEqual("[CompactEcho]" in test.stdout, success)
                self.assertIn("600 passed" if success else " failed", test.stdout)


if __name__ == "__main__":
    unittest.main()
