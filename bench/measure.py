"""Run paired real Codex CLI tests in throwaway workspaces. Requires explicit --live."""

import argparse
import hashlib
import json
import os
from pathlib import Path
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
DEFAULT_CASES = [
    ("pass100", 100),
    ("pass300", 300),
    ("slow", 80),
    ("failure", 100),
    ("quiet", 100),
    ("detail", 100),
    ("project", 29),
]
# Keep additional metered cases opt-in. The quiet controls get the same mode.
TOTALS = {"pass400", "pass600", "pass800", "edit-shipping", "edit-stock", "edit-total"}
CASES = DEFAULT_CASES + [
    ("pass400", 400),
    ("pass600", 600),
    ("pass800", 800),
    ("edit-quiet", 600),
    ("edit-total", 600),
    ("edit-shipping", 600),
    ("edit-stock", 600),
    ("middle", 100),
    ("parameter", 100),
]


# Short coding tasks, each with three distinct parameter groups in one file.
EDITS = {
    "total": ("price * units", "Return the total price in cents, with no discounts."),
    "shipping": (
        "0 if price * units >= 5000 else 495",
        "Return 0 cents for orders of at least 5000 cents, otherwise 495 cents.",
    ),
    "stock": ("max(0, price - units)", "Return the remaining stock, clamped to zero."),
}


def edit_fixture(d, name, count, nonce):
    task = "total" if name == "edit-quiet" else name.removeprefix("edit-")
    formula, description = EDITS[task]
    params = "available, sold" if task == "stock" else "unit_cents, quantity"
    (d / "cart.py").write_text(f'def {task}({params}):\n    """{description}"""\n    return -1\n')
    price = "0 if sku == 1 else " if task == "stock" else ""
    tests = f"import pytest\nfrom cart import {task}\n"
    for idx in range(3):
        tests += f"""
@pytest.mark.parametrize("sku", range({count // 3}))
def test_{task}_{nonce}_{idx}(sku):
    price = {price}(sku * {idx + 1} + {idx}) * 5
    units = (sku + {idx * 3}) % 15
    assert {task}(price, units) == ({formula})
"""
    (d / "test_cart.py").write_text(tests)


def fixture(d, name, count, enabled, nonce, offer_lookup=False):
    exe = shutil.which("node")
    runner = shutil.which("pytest")
    if not exe or not runner:
        raise RuntimeError("Install Node and pytest before running")
    commands = [
        runner,
        "-p",
        "no:cacheprovider",
        "--color=no",
        "-q" if name in ("quiet", "edit-quiet") else "-v",
    ]
    if name.startswith("edit-"):
        edit_fixture(d, name, count, nonce)
    elif name == "project":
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
    elif name in ("middle", "parameter"):
        # Both arms get the same opaque labels. The prefix alone cannot reveal the answer.
        suffixes = [
            hashlib.sha256(f"{name}/{nonce}/{i}".encode()).hexdigest()[:8] for i in range(count)
        ]
        if name == "middle":
            labels = [f"test_order_{i:03d}_{suffix}" for i, suffix in enumerate(suffixes)]
            source = "".join(
                f"def {label}():\n    assert {i} * 2 == {i + i}\n\n"
                for i, label in enumerate(labels)
            )
        else:
            labels = [f"sku-{i:03d}-{suffix}" for i, suffix in enumerate(suffixes)]
            source = (
                "import pytest\n"
                f"@pytest.mark.parametrize('sku', range({count}), ids={labels!r})\n"
                "def test_order(sku):\n    assert sku * 2 == sku + sku\n"
            )
        (d / "test_cart.py").write_text(source)
    else:
        stmt = "assert sku != 49" if name == "failure" else "assert sku*19 + sku*11 == sku*30"
        (d / "test_cart.py").write_text(
            f"""import pytest
@pytest.mark.parametrize('sku',range({count}))
def test_cart_{nonce}(sku):
    {stmt}
"""
        )
    launch = shlex.join(commands)
    if enabled:
        # The agent must choose the lookup and its argument from the question.
        # No answer key or selected row number is injected by the fixture.
        wrapper = shlex.join([exe, str(PLUGIN / "run.mjs")])
        if name in TOTALS or name in {"quiet", "edit-quiet"}:
            wrapper += " --totals"
        launch = wrapper + (' "$@"' if offer_lookup else "") + " -- " + launch
    suite = d / "suite"
    suite.write_text(
        "#!/bin/sh\necho run >> .suite-runs || exit 125\n"
        'export NO_COLOR=1 PYTHONDONTWRITEBYTECODE=1 PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 TMPDIR="$PWD"\nexec '
        + launch
        + "\n"
    )
    suite.chmod(0o700)
    if name == "detail":
        question = "Return only the full pytest function name of the first passing test, without the path or parameters. If needed, read only the full test log referenced in the output."
        expected = "test_cart_" + nonce
    elif name in ("middle", "parameter"):
        question = (
            "Return only the full passing pytest function name starting with test_order_049_, without the path."
            if name == "middle"
            else "Return only the full pytest parameter ID starting with sku-049-, without brackets."
        )
        question += " If needed, read only the full test log referenced in the output."
        expected = labels[49]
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
    if name.startswith("edit-"):
        prompt = (
            "Fix the incorrect implementation in cart.py to follow its docstring. "
            "Change only that file. Run ./suite exactly once to verify. " + question
        )
    if enabled and offer_lookup == "required":
        prompt = (
            "Run ./suite once with exactly one selector, either --at N (1-based pass) "
            "or --find TEXT (literal test ID substring). Do not edit or inspect project files. "
            + question
        )
    elif enabled and offer_lookup:
        prompt += " For a lookup use ./suite --at N (1-based pass) or ./suite --find TEXT (literal substring of the test ID)."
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
    original = (
        {p.name: p.read_bytes() for p in d.iterdir() if p.is_file()}
        if name.startswith("edit-")
        else {}
    )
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
    # Count invocations inside the script, including repeated runs in one shell command.
    marker = d / ".suite-runs"
    runs = len(marker.read_text().splitlines()) if marker.exists() else 0
    if not messages or len(test) != 1 or runs != 1:
        raise RuntimeError("Expected one actual suite run and an answer")
    followups = cmds[cmds.index(test[0]) + 1 :]
    out = test[0]["aggregated_output"]
    hit = "[CompactEcho]" in out
    logs = list(d.glob("compactecho-run-*/stdout.log"))
    needle = {"slow": "sku 37", "project": "tests/cli.test.ts"}.get(name, " PASSED ")
    backup = bool(logs and needle in logs[0].read_text()) if hit else None
    correct = messages[-1].strip().strip("`") == expected and test[0]["exit_code"] == int(
        name == "failure"
    )
    if original:
        correct = (
            correct
            and all(
                ((d / k).read_bytes() != data) == (k == "cart.py") for k, data in original.items()
            )
            and "600 passed" in out
            and not any(
                p.name not in original
                and p.name != ".suite-runs"
                and p not in [f.parent for f in logs]
                for p in d.iterdir()
            )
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
        runs=runs,
        used_lookup=any(flag in test[0].get("command", "") for flag in ("--at ", "--find ")),
        log_followups=sum(
            "stdout.log" in e.get("command", "") or "compactecho-run-" in e.get("command", "")
            for e in followups
        ),
        shell_filter=any(
            k in test[0].get("command", "") for k in ("|", ">", "grep ", "tail ", "awk ", "sed ")
        ),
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
        "--cases", nargs="+", choices=[n for n, _ in CASES], default=[n for n, _ in DEFAULT_CASES]
    )
    query = ap.add_mutually_exclusive_group()
    query.add_argument(
        "--require-lookup",
        dest="offer_lookup",
        action="store_const",
        const="required",
        help="Require the agent to choose a selector for the wrapped test run",
    )
    query.add_argument(
        "--offer-lookup",
        action="store_true",
        help="Tell the wrapped agent about the optional query flags and let it choose",
    )
    opt = ap.parse_args()
    if opt.offer_lookup and not set(opt.cases) <= {"detail", "middle", "parameter"}:
        ap.error("Lookup mode requires one or more of --cases detail middle parameter")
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
                        prompt, expected = fixture(d, name, n, enabled, nonce, opt.offer_lookup)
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
                        if enabled and name in TOTALS and not row["folded"]:
                            raise RuntimeError(
                                "The requested totals mode was not applied. Check the launcher."
                            )
                        if not row["correct"] or row["backup"] is False:
                            raise RuntimeError("Quality check failed. Inspect this pair.")


if __name__ == "__main__":
    main()
