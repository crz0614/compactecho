"""Verify the complete coding experiment from aggregate records, without model access."""

import argparse
import json
import math
from pathlib import Path

if __package__:
    from .report import DATA, cost, read_pairs
else:
    from report import DATA, cost, read_pairs

WORK = DATA.with_name("work.jsonl")
CASES = ("ce-fields", "ce-selectors", "ms-parse", "ms-format", "bits-sequence", "bits-codec")
MODES = ("separate", "manual", "batch", "pack", "g3", "snap", "work")
CHECKS = ("upstream", "hidden", "verified", "changed", "scopeOK")
COUNTERS = (
    "input_tokens",
    "cached_input_tokens",
    "cache_write_input_tokens",
    "output_tokens",
    "reasoning_output_tokens",
)
METRICS = (
    "turns",
    "commands",
    "readCommands",
    "sourceBytes",
    "prefillBytes",
    "prefillMatchedBytes",
    "commandMatchedBytes",
    "matchedBytes",
    "repeatedBytes",
)


def validate(row):
    mode = row["stage"]
    tokens = row["tokens"]
    values = [tokens[k] for k in COUNTERS] + [row[k] for k in METRICS]
    if any(type(n) is not int or n < 0 for n in values):
        raise ValueError("Invalid counter")
    if tokens["reasoning_output_tokens"] > tokens["output_tokens"]:
        raise ValueError("Reasoning exceeds reported output")
    estimate = cost(tokens)
    if (
        row["model"] != "gpt-6.2-sol"
        or estimate <= 0
        or type(row["credits"]) not in (float, int)
        or not math.isclose(estimate, row["credits"], rel_tol=0, abs_tol=1e-10)
    ):
        raise ValueError("Unexpected model or estimate")
    if row["turns"] != (2 if mode == "separate" else 1):
        raise ValueError("Wrong number of turns")
    if any(type(row[k]) is not bool for k in CHECKS) or row["correct"] is not all(
        row[k] for k in CHECKS
    ):
        raise ValueError("Inconsistent quality flags")
    attached = mode in ("pack", "snap")
    size, reads = row["sourceBytes"], row["readCommands"]
    pre, cmd = row["prefillMatchedBytes"], row["commandMatchedBytes"]
    if (
        not size
        or (row["verified"] and row["commands"] < row["turns"])
        or reads > row["commands"]
        or bool(cmd) != bool(reads)
        or row["prefillBytes"] != (size if attached else 0)
        or pre > row["prefillBytes"]
        or cmd > reads * size
        or row["matchedBytes"] != pre + cmd
    ):
        raise ValueError("Inconsistent source metrics")


def load(path):
    rows = {}
    for line in path.read_text(encoding="utf8").splitlines():
        row = json.loads(line)
        key = row["stage"], row["case"]
        if key in rows or key[0] not in MODES or key[1] not in CASES:
            raise ValueError(f"Unexpected or duplicate record {key}")
        validate(row)
        rows[key] = row
    missing = [(mode, case) for mode in MODES for case in CASES if (mode, case) not in rows]
    if missing:
        raise ValueError(f"Missing records {missing}")
    for case in CASES:
        # A full snapshot includes every matchable line. Any matching command
        # after that snapshot repeats those original bytes, even after edits.
        source = rows["pack", case]
        matchable = source["prefillMatchedBytes"]
        for mode in MODES:
            r = rows[mode, case]
            unique = r["matchedBytes"] - r["repeatedBytes"]
            if (
                r["sourceBytes"] != source["sourceBytes"]
                or r["prefillMatchedBytes"] != (matchable if mode in ("pack", "snap") else 0)
                or not r["prefillMatchedBytes"] <= unique <= matchable
                or r["commandMatchedBytes"] > r["readCommands"] * unique
            ):
                raise ValueError(f"Inconsistent overlap in {mode} / {case}")
    return rows


def historical_control():
    pairs = read_pairs(DATA)
    controls = [pairs["counts-cli", "quiet", i] for i in (1, 2)]
    return max(abs(cost(p["on"]["tokens"]) / cost(p["off"]["tokens"]) - 1) for p in controls)


def report(rows):
    swing = historical_control()
    print(f"Historical v0.4 quiet-count control {swing:.2%} (not concurrent).")
    print("Mode       Quality   Credits  Commands   Reads   Prefill B  Matched B  Repeated B")
    totals = {}
    for mode in MODES:
        group = [rows[mode, case] for case in CASES]
        n = sum(r["correct"] for r in group)
        total = sum(cost(r["tokens"]) for r in group)
        totals[mode] = total
        columns = ("commands", "readCommands", "prefillBytes", "matchedBytes", "repeatedBytes")
        print(
            f"{mode:10} {n}/{len(group)}   {total:9.6f}"
            + "".join(f"{sum(r[k] for r in group):11}" for k in columns)
        )
        for row in group:
            if not row["correct"]:
                print("  Failed", row["case"], ", ".join(k for k in CHECKS if not row[k]))
    print("Matched bytes include attached source. Command matches are partial observations.")
    print("Positive changes mean lower estimated usage. All records are included.")
    for case in CASES:
        separate, manual, work = (rows[stage, case]["credits"] for stage in ("separate", "manual", "work"))
        print(f"{case:15} {separate:.6f} separate  {manual:.6f} manual  {work:.6f} work")
    passed = False
    for base in ("separate", "manual"):
        wins = sum(cost(rows["work", c]["tokens"]) < cost(rows[base, c]["tokens"]) for c in CASES)
        reduction = 1 - totals["work"] / totals[base]
        quality = all(rows[m, c]["correct"] for m in ("work", base) for c in CASES)
        fewer_repeats = sum(rows["work", c]["repeatedBytes"] for c in CASES) < sum(
            rows[base, c]["repeatedBytes"] for c in CASES
        )
        print(
            f"work vs {base}  {wins}/{len(CASES)} lower, {reduction:+.2%} pooled reduction, "
            f"all checks passed={quality}, fewer repeated bytes={fewer_repeats}"
        )
        if base == "separate":
            passed = (
                quality and wins == len(CASES) and fewer_repeats and reduction > max(0.05, swing)
            )
        elif wins != len(CASES) or not quality:
            print("No consistent advantage established over manual grouping.")
    print("Work vs separate gate", "PASS" if passed else "FAIL")
    return passed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path, nargs="?", default=WORK)
    raise SystemExit(0 if report(load(parser.parse_args().path)) else 1)
