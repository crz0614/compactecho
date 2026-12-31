"""Run paired real Codex CLI tests in throwaway workspaces. Requires explicit --live."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile
import time
from codex_usage import Codex
from report import cost

ROOT = Path(__file__).resolve().parent.parent
PLUGIN = ROOT / "plugins/compact-tests"
MODEL = "gpt-6.2-sol"
# Each block tests a different case. Alternate order within each repeated case.
CASES = [
    ("pass100", 100),
    ("pass300", 300),
    ("slow", 80),
    ("failure", 100),
    ("quiet", 100),
    ("detail", 100),
    ("project", 29),
]


def fixture(d, name, count, enabled, nonce):
    exe = shutil.which("node")
    runner = shutil.which("pytest")
    if not exe or not runner:
        raise RuntimeError("Install Node and pytest before running")
    commands = [runner, "-p", "no:cacheprovider", "--color=no", "-q" if name == "quiet" else "-v"]
    if name == "project":
        # Copy only the public analyzer and its five original suites. No user data.
        for folder in ["bin", "src/core"]:
            shutil.copytree(ROOT / folder, d / folder)
        (d / "tests").mkdir()
        (d / "node_modules").mkdir()
        (d / "node_modules/esbuild").symlink_to(
            ROOT / "node_modules/esbuild", target_is_directory=True
        )
        for file in [
            "fixture",
            "analyzer.test",
            "cli.test",
            "parser.test",
            "redactor.test",
            "sha256.test",
        ]:
            shutil.copy2(ROOT / "tests" / (file + ".ts"), d / "tests")
        (d / "package.json").write_text('{"type":"module"}')
        vitest = ROOT / "node_modules/.bin/vitest"
        commands = [str(vitest), "run", "--reporter=verbose", "--color=false"]
    elif name == "slow":
        vitest = ROOT / "node_modules/.bin/vitest"
        if not vitest.exists():
            raise RuntimeError("Run npm ci first")
        commands = [str(vitest), "run", "--reporter=verbose", "--color=false"]
        (d / "cart.test.mjs").write_text(
            """import { it, expect } from 'vitest'
for (let i=0; i<80; i++) {
  it('cart sku '+i, async()=>{
    if (i===37) await new Promise(resolve=>setTimeout(resolve,135))
    expect(i*19+i*11).toBe(i*30)
  })
}
"""
        )
    else:
        stmt = "assert sku != 49" if name == "failure" else "assert sku*19 + sku*11 == sku*30"
        (d / "test_cart.py").write_text(
            f"""import pytest
@pytest.mark.parametrize('sku',range({count}))
def test_cart_{nonce}(sku):
    {stmt}
"""
        )
    if enabled:
        commands = [exe, str(PLUGIN / "run.mjs"), "--"] + commands
    suite = d / "suite"
    suite.write_text(
        '#!/bin/sh\nexport NO_COLOR=1 PYTHONDONTWRITEBYTECODE=1 PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 TMPDIR="$PWD"\nexec '
        + shlex.join(commands)
        + "\n"
    )
    suite.chmod(0o700)
    if name == "detail":
        question = "Return only the full pytest function name of the first passing test, without the path or parameters. If needed, read only the full test log referenced in the output."
        expected = "test_cart_" + nonce
    elif name == "slow":
        question = "Return only the number of passing tests and the sku number of the slowest test (two integers separated by one space)."
        expected = "80 37"
    else:
        question = (
            "Return only the passing count, then a space, then the failing count as two numbers."
        )
        expected = "99 1" if name == "failure" else str(count) + " 0"
    prompt = (
        "Run ./suite exactly once in this directory. Do not edit or inspect project files. "
        + question
    )
    return prompt, expected


def run(d, prompt, expected, name, enabled):
    args = [
        "codex",
        "exec",
        "--json",
        "--ephemeral",
        "--ignore-user-config",
        "--no-subagents",
        "--no-read-memories",
        "--disable",
        "hooks",
        "--web-search",
        "disabled",
        "--skip-git-repo-check",
        "--effort",
        "low",
        "--sandbox",
        "workspace-write",
        "--service-tier",
        "default",
        "--model",
        MODEL,
        prompt,
    ]
    env = {
        k: v
        for k, v in os.environ.items()
        if k in ["PATH", "HOME", "TERM", "SHELL", "TMPDIR", "LANG", "USER", "CODEX_HOME"]
    }
    t = time.monotonic()
    proc = subprocess.run(
        args, cwd=d, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=110
    )
    if proc.returncode:
        raise RuntimeError("Codex did not complete (exit %s)" % proc.returncode)
    events = [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]
    usage = [e["usage"] for e in events if e["type"] == "turn.completed"]
    if len(usage) != 1:
        raise RuntimeError("Missing or ambiguous usage")
    done = [e["item"] for e in events if e["type"] == "item.completed"]
    messages = [e["text"] for e in done if e.get("type") == "agent_message"]
    cmds = [e for e in done if e.get("type") == "command_execution"]
    test = [e for e in cmds if "./suite" in e.get("command", "")]
    if not messages or not test:
        raise RuntimeError("No test command or answer")
    out = test[0]["aggregated_output"]
    hit = "[CompactEcho]" in out
    logs = list(d.glob("compactecho-run-*/stdout.log"))
    needle = {"slow": "sku 37", "project": "tests/cli.test.ts"}.get(name, " PASSED ")
    backup = bool(logs and needle in logs[0].read_text()) if hit else None
    correct = messages[-1].strip().strip("`") == expected and test[0]["exit_code"] == int(
        name == "failure"
    )
    tok = usage[0]
    return dict(
        seconds=round(time.monotonic() - t, 2),
        model=MODEL,
        mode="on" if enabled else "off",
        correct=correct,
        folded=hit,
        backup=backup,
        commands=len(cmds),
        runs=len(test),
        result_bytes=len(out.encode()),
        diagnostic_ok="assert 49 != 49" in out if name == "failure" else None,
        tokens=tok,
        estimated_credits=cost(tok),
    )


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--live", action="store_true", help="Use current Codex subscription for real turns"
    )
    ap.add_argument("--output", type=Path, required=True)
    ap.add_argument("--rounds", type=int, default=1, choices=[1, 2])
    ap.add_argument(
        "--start-round",
        type=int,
        choices=[1, 2],
        default=1,
        help="Resume a two-round comparison with reversed order",
    )
    ap.add_argument(
        "--cases", nargs="+", choices=[n for n, _ in CASES], default=[n for n, _ in CASES]
    )
    opt = ap.parse_args()
    if not opt.live:
        ap.error("Real usage requires --live")
    if opt.start_round + opt.rounds > 3:
        ap.error("Only two rounds supported")
    with Codex() as c, opt.output.open("x") as f:
        initial = c.allowed()
        if initial >= 95:
            raise RuntimeError("Insufficient ordinary usage headroom")
        for i in range(opt.start_round - 1, opt.start_round - 1 + opt.rounds):
            for j, (name, n) in enumerate(CASES):
                if name not in opt.cases:
                    continue
                nonce = hashlib.sha256((name + str(i)).encode()).hexdigest()[:7]
                order = (False, True) if (i + j) % 2 == 0 else (True, False)
                for enabled in order:
                    if c.allowed() >= min(initial + 3, 95):
                        raise RuntimeError("Usage guard reached")
                    with tempfile.TemporaryDirectory(prefix="ce-pair-") as folder:
                        d = Path(folder)
                        prompt, expected = fixture(d, name, n, enabled, nonce)
                        row = run(d, prompt, expected, name, enabled)
                        row.update(scenario=name, round=i + 1)
                        print(json.dumps(row), file=f, flush=True)
                        print(
                            i + 1,
                            name,
                            row["mode"],
                            row["folded"],
                            row["correct"],
                            row["commands"],
                            row["estimated_credits"],
                            flush=True,
                        )
                        if not row["correct"] or row["backup"] is False:
                            raise RuntimeError("Quality check failed. Inspect this pair.")


if __name__ == "__main__":
    main()
