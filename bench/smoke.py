"""Run the local wrapper against a synthetic pytest suite. No model required."""

import os
import shutil
from pathlib import Path
import subprocess
import sys
import tempfile

RUNNER = Path(__file__).resolve().parents[1] / "plugins/compact-tests/run.mjs"


def run(folder, flag, fail=False, query=(), mixed=False):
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
        f"@pytest.mark.parametrize('sku', range(100), ids={['sku-%03d-amberbee' % i for i in range(100)] if mixed else None!r})\n"
        "def test_cart(sku):\n"
        f"    assert sku != {49 if fail else -1}\n"
    )
    result = subprocess.run(
        [
            "node",
            str(RUNNER),
            *query,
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
    untouched = run(root, "-v")
    assert untouched.count(" PASSED ") == 100 and "[CompactEcho]" not in untouched
    assert not list(root.glob("compactecho-run-*"))
    output = run(root, "-v", query=("--compact",))
    assert "[CompactEcho]" in output and "100 passed" in output, output
    (backup,) = root.glob("compactecho-run-*/stdout.log")
    assert str(backup) in output and backup.stat().st_mode & 0o077 == 0
    raw = backup.read_text()
    assert all(f"test_cart.py::test_cart[{i}] PASSED" in raw for i in range(100))
    assert "100 passed" in raw and len(output) < len(raw)
    assert "test_cart[0] PASSED" in output and "test_cart[99] PASSED" in output
    print(
        f"- 100 passed. Default stayed intact. With --compact the output went from {len(raw.encode())} to {len(output.encode())} bytes. The complete private backup is recoverable."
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
    for query in [("--find", "test_cart[49]"), ("--at", "50")]:
        match = run(root, "-v", query=query)
        assert "test_cart[49] PASSED" in match and match.count(" PASSED ") == 1
        assert "100 passed" in match and "[CompactEcho]" in match
        saved = Path(match.split("Full test output: ")[1].strip())
        assert saved.parent.parent.resolve() == root.resolve()
        assert saved.read_text().count(" PASSED ") == 100
        failed = run(root, "-v", fail=True, query=query)
        assert "[CompactEcho]" not in failed and "assert 49 != 49" in failed
    selected = run(root, "-v", query=("--find", "not present"))
    assert "100 passed" in selected and selected.count(" PASSED ") == 100
    print(
        "- Literal and ordinal lookups returned the 50th ID. Failure and unmatched lookups retained the full log."
    )

    mixed = run(root, "-v", mixed=True)
    assert "[CompactEcho]" not in mixed and mixed.count(" PASSED ") == 100
    assert "test_cart[sku-049-amberbee] PASSED" in mixed
    filtered = run(root, "-v", query=("--find", "sku-049-"), mixed=True)
    assert "[CompactEcho]" in filtered and filtered.count(" PASSED ") == 1
    assert "test_cart[sku-049-amberbee] PASSED" in filtered and "100 passed" in filtered
    print(
        "- The conservative default left a mixed-ID report intact. A focused lookup kept the exact ID."
    )

    # No executable is on PATH. Querying an existing file cannot rely on a new test run.

    original = {log: log.read_bytes() for log in root.glob("compactecho-run-*/stdout.log")}
    node = shutil.which("node")
    assert node
    for selector in [("--find", "test_cart[49]"), ("--at", "50"), ("--at", "100")]:
        text = subprocess.check_output(
            [node, str(RUNNER), *selector, "--log", str(backup)],
            env={"PATH": "", "TMPDIR": str(root)},
            cwd=root,
            text=True,
            timeout=10,
        )
        target = 99 if selector[-1] == "100" else 49
        assert text.count(" PASSED ") == 1 and f"test_cart[{target}] PASSED" in text
    assert original == {log: log.read_bytes() for log in root.glob("compactecho-run-*/stdout.log")}
    print(
        "- Offline queries returned the requested rows with no executables on PATH and no changes to saved logs."
    )
