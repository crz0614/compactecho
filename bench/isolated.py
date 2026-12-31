"""Measure a minimal tool loop with synthetic pytest data. Requires a logged-in Codex CLI."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import time
from measure import fixture, MODEL
from codex_usage import Codex
from report import cost


# Fixed selectors only use the question. No random answer suffix is included.
SELECTORS = {
    "detail": ["--at", "1"],
    "middle": ["--find", "test_order_049_"],
    "parameter": ["--find", "sku-049-"],
}


def pair_member(client, root, name, count, enabled, number, focused=False):
    nonce = hashlib.sha256(f"{name}/{number}".encode()).hexdigest()[:7]
    selector = SELECTORS[name] if focused and enabled else []
    task, expected = fixture(root, name, count, enabled, nonce, bool(selector))
    result = None

    def execute(tool):
        nonlocal result
        if tool == "full_log":
            return next(root.glob("compactecho-run-*/stdout.log")).read_text()
        result = subprocess.run(
            ["./suite", *selector], cwd=root, capture_output=True, text=True, timeout=20, check=True
        )
        if result.stderr:
            raise RuntimeError("Unexpected diagnostics")
        return "Exit 0\n" + result.stdout

    t = time.monotonic()
    prompt = "Call run_tests once. Return just two integers, the passed count and failed count, separated by a space."
    if name in ("detail", "middle", "parameter"):
        question = task.split("project files. ", 1)[1].split(" If needed,", 1)[0]
        prompt = (
            "Call run_tests once. " + question + " If needed, use full_log for missing details."
        )
    _, answer = client.run(MODEL, prompt, execute)
    if result is None or not answer["tokens"]:
        raise RuntimeError("Missing suite output or accounting")
    out = result.stdout
    hit = "[CompactEcho]" in out
    backup = (
        any(" PASSED " in f.read_text() for f in root.glob("compactecho-run-*/stdout.log"))
        if hit
        else None
    )
    tok = answer["tokens"]
    tokens = dict(
        input_tokens=tok["inputTokens"],
        cached_input_tokens=tok["cachedInputTokens"],
        output_tokens=tok["outputTokens"],
        reasoning_output_tokens=tok["reasoningOutputTokens"],
        cache_write_input_tokens=tok.get("cacheWriteInputTokens", 0),
    )
    return dict(
        scenario=name,
        round=number,
        mode="on" if enabled else "off",
        model=MODEL,
        correct=answer["answer"].strip("`") == expected,
        seconds=round(time.monotonic() - t, 2),
        folded=hit,
        backup=backup,
        commands=len(answer["calls"]),
        log_followups=answer["calls"].count("full_log"),
        used_lookup=bool(selector),
        runs=answer["calls"].count("run_tests"),
        result_bytes=len(out.encode()),
        diagnostic_ok=None,
        tokens=tokens,
        estimated_credits=cost(tokens),
    )


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--live", action="store_true")
    ap.add_argument("--output", type=Path, required=True)
    group = ap.add_mutually_exclusive_group()
    group.add_argument(
        "--focused",
        action="store_true",
        help="Only run six fixed-selector pairs in a small tool context",
    )
    group.add_argument(
        "--lookups",
        action="store_true",
        help="Include paired name and parameter lookups in both orders, plus a second quiet control",
    )
    args = ap.parse_args()
    if not args.live:
        ap.error("Real usage requires --live")
    with Codex() as c, args.output.open("x") as f:
        limit = min(95, c.allowed() + 2)
        cases = [("pass100", 100, 1), ("pass300", 300, 1), ("quiet", 100, 1)]
        if args.focused:
            cases = [(name, 100, i) for i in (1, 2) for name in SELECTORS]
        if args.lookups:
            cases += [(name, 100, i) for i in (1, 2) for name in ("detail", "middle", "parameter")]
            cases.append(("quiet", 100, 2))
        for idx, (name, n, number) in enumerate(cases):
            order = (False, True) if idx % 2 == 0 else (True, False)
            for enabled in order:
                if c.allowed() >= limit:
                    raise RuntimeError("Usage guard reached")
                with tempfile.TemporaryDirectory(prefix="ce-tool-") as tmp:
                    row = pair_member(c, Path(tmp), name, n, enabled, number, args.focused)
                    print(json.dumps(row), file=f, flush=True)
                    print(name, row["mode"], row["correct"], row["estimated_credits"], flush=True)
                    if not row["correct"] or row["backup"] is False or row["runs"] != 1:
                        raise RuntimeError("Quality check failed")


if __name__ == "__main__":
    main()
