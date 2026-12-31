"""Replay the six original name requests locally. No model, account or service."""

import hashlib
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from measure import fixture, PLUGIN

# Only the search term in the original question is supplied, never the secret suffix.
QUERIES = {
    "detail": ["--field", "function", "--at", "1"],
    "middle": ["--field", "function", "--find", "test_order_049_"],
    "parameter": ["--field", "parameter", "--find", "sku-049-"],
}


def check(d, name, iteration):
    nonce = hashlib.sha256((name + str(iteration)).encode()).hexdigest()[:7]
    _, expected = fixture(d, name, 100, True, nonce, offer_lookup=True)
    args = QUERIES[name]
    res = subprocess.run(
        ["./suite", *args],
        cwd=d,
        env=dict(os.environ, PYTEST_ADDOPTS="", COMPACTECHO_FULL="0"),
        check=True,
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert res.stdout == expected + "\n", name
    (backup,) = d.glob("compactecho-run-*/stdout.log")
    assert backup.read_text().count(" PASSED ") == 100
    assert str(backup) in res.stderr
    reread = subprocess.check_output(
        [shutil.which("node"), str(PLUGIN / "run.mjs"), *args, "--log", str(backup)],
        cwd=d,
        env={"PATH": ""},
        text=True,
        timeout=10,
    )
    assert reread == res.stdout
    assert (d / ".suite-runs").read_text() == "run\n"
    # Replay the exact same stdout through the automatic route, including timestamps.
    replay = d / "pytest"
    replay.write_text('#!/bin/sh\ncat "$1"\n')
    replay.chmod(0o700)
    raw = subprocess.run(
        ["node", str(PLUGIN / "run.mjs"), "--", str(replay), str(backup)],
        env=dict(os.environ, TMPDIR=str(d), COMPACTECHO_FULL="0"),
        cwd=d,
        check=True,
        capture_output=True,
        timeout=10,
    )
    assert raw.stdout == backup.read_bytes() and not raw.stderr
    assert list(d.glob("compactecho-run-*/stdout.log")) == [backup]


if __name__ == "__main__":
    for i in range(2):
        for case in QUERIES:
            with tempfile.TemporaryDirectory(prefix="ce-local-") as folder:
                check(Path(folder).resolve(), case, i)
                print(
                    f"{i + 1} {case}: exact live and saved answers, byte-identical automatic output"
                )
