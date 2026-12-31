"""Run the local wrapper against a synthetic pytest suite. No model required."""

import os
from pathlib import Path
import subprocess
import sys
import tempfile

RUNNER = Path(__file__).resolve().parents[1] / "plugins/compact-tests/run.mjs"


def run(folder, flag, fail=False):
    env = dict(
        os.environ,
        TMPDIR=str(folder),
        PYTEST_DISABLE_PLUGIN_AUTOLOAD="1",
        PYTEST_ADDOPTS="",
        PYTHONDONTWRITEBYTECODE="1",
        COMPACTECHO_FULL="0",
        NO_COLOR="1",
    )
    (folder / "test_cart.py").write_text(
        "import pytest\n"
        "@pytest.mark.parametrize('sku', range(100))\n"
        "def test_cart(sku):\n"
        f"    assert sku != {49 if fail else -1}\n"
    )
    result = subprocess.run(
        [
            "node",
            str(RUNNER),
            "--",
            sys.executable,
            "-m",
            "pytest",
            "-p",
            "no:cacheprovider",
            "--color=no",
            flag,
        ],
        cwd=folder,
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert result.returncode == int(fail), result.stdout + result.stderr
    assert not result.stderr, result.stderr
    return result.stdout


with tempfile.TemporaryDirectory(prefix="compactecho-smoke-") as temp:
    root = Path(temp)
    output = run(root, "-v")
    assert "[CompactEcho]" in output and "100 passed" in output, output
    (backup,) = root.glob("compactecho-run-*/stdout.log")
    assert str(backup) in output and backup.stat().st_mode & 0o077 == 0
    raw = backup.read_text()
    assert all(f"test_cart.py::test_cart[{i}] PASSED" in raw for i in range(100))
    assert "100 passed" in raw and len(output) < len(raw)
    assert "test_cart[0] PASSED" in output and "test_cart[99] PASSED" in output
    print(
        f"- 100 passed. Test output went from {len(raw.encode())} to {len(output.encode())} bytes. The complete private backup is recoverable."
    )
    quiet = run(root, "--quiet")
    assert "[CompactEcho]" not in quiet and "100 passed" in quiet, quiet
    failure = run(root, "-v", fail=True)
    assert "[CompactEcho]" not in failure and "assert 49 != 49" in failure, failure
    assert "1 failed, 99 passed" in failure and failure.count(" PASSED ") == 99
    assert list(root.glob("compactecho-run-*/stdout.log")) == [backup]
    print(
        "- Quiet mode stayed compact. A deliberate failure preserved the assertion and exit status."
    )
