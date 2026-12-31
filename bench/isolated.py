"""Measure a minimal tool loop with synthetic pytest data. Requires a logged-in Codex CLI."""

import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import time
from measure import fixture, MODEL
from codex_usage import Codex
from report import cost


def pair_member(client, root, name, count, enabled):
    _, expected = fixture(root, name, count, enabled, "totals")
    result = None

    def execute(tool):
        nonlocal result
        if tool == "full_log":
            return next(root.glob("compactecho-run-*/stdout.log")).read_text()
        result = subprocess.run(
            ["./suite"], cwd=root, capture_output=True, text=True, timeout=20, check=True
        )
        if result.stderr:
            raise RuntimeError("Unexpected diagnostics")
        return "Exit 0\n" + result.stdout

    t = time.monotonic()
    prompt = "Call run_tests once. Return just two integers, the passed count and failed count, separated by a space."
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
        round=1,
        mode="on" if enabled else "off",
        model=MODEL,
        correct=answer["answer"] == expected,
        seconds=round(time.monotonic() - t, 2),
        folded=hit,
        backup=backup,
        commands=len(answer["calls"]),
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
    args = ap.parse_args()
    if not args.live:
        ap.error("Real usage requires --live")
    with Codex() as c, args.output.open("x") as f:
        limit = min(95, c.allowed() + 2)
        for name, n, order in [
            ("pass100", 100, [False, True]),
            ("pass300", 300, [True, False]),
            ("quiet", 100, [False, True]),
        ]:
            for enabled in order:
                if c.allowed() >= limit:
                    raise RuntimeError("Usage guard reached")
                with tempfile.TemporaryDirectory(prefix="ce-tool-") as tmp:
                    row = pair_member(c, Path(tmp), name, n, enabled)
                    print(json.dumps(row), file=f, flush=True)
                    print(name, row["mode"], row["correct"], row["estimated_credits"], flush=True)
                    if not row["correct"] or row["backup"] is False:
                        raise RuntimeError("Quality check failed")


if __name__ == "__main__":
    main()
