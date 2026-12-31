"""Check recorded Codex pairs and print weighted estimates offline. No login required."""

import argparse
from collections import defaultdict
import json
import math
from pathlib import Path

if __package__:
    from .gate import gate
else:
    from gate import gate

DATA = Path(__file__).parent / "results" / "codex.jsonl"


def cost(tokens):
    # GPT-6.2 Sol at standard speed. See README for source and limitations.
    for key in ("input_tokens", "cached_input_tokens", "output_tokens"):
        if type(tokens[key]) is not int or tokens[key] < 0:
            raise ValueError("Invalid usage counter")
    cached = tokens["cached_input_tokens"]
    fresh = tokens["input_tokens"] - cached
    if fresh < 0 or tokens.get("cache_write_input_tokens", 0):
        raise ValueError("Unknown cache accounting")
    return (50 * fresh + 2.5 * cached + 250 * tokens["output_tokens"]) / 1_000_000


def read_pairs(path):
    pairs = defaultdict(dict)
    for line in path.read_text().splitlines():
        row = json.loads(line)
        key = (row.get("stage", "local"), row["scenario"], row["round"])
        mode = row["mode"]
        if mode not in ("on", "off") or mode in pairs[key]:
            raise ValueError(f"Unknown or duplicate mode for {key}")
        if row["model"] != "gpt-6.2-sol" or not math.isclose(
            cost(row["tokens"]), row["estimated_credits"], abs_tol=1e-8
        ):
            raise ValueError(f"Unexpected model or usage estimate for {key}")
        if row["correct"] is not True or row["runs"] != 1 or row["commands"] < 1:
            raise ValueError(f"Answer or command check failed for {key}")
        if row["folded"] and (mode == "off" or row["backup"] is not True):
            raise ValueError(f"Missing backup or unexpected rewrite for {key}")
        if row["scenario"] in ("failure", "quiet") and row["folded"]:
            raise ValueError(f"Control rewritten for {key}")
        if row["scenario"] == "failure" and row["diagnostic_ok"] is not True:
            raise ValueError(f"Failure detail missing for {key}")
        pairs[key][mode] = row
    if not pairs or any(set(pair) != {"on", "off"} for pair in pairs.values()):
        raise ValueError("Expected complete off/on pairs")
    for key, pair in pairs.items():
        off, on = pair["off"], pair["on"]
        if key[0] in ("lookup-cli", "lookup-tools"):
            if not on.get("used_lookup") or off.get("used_lookup") or not on["folded"]:
                raise ValueError(f"Selector did not run for {key}")
            if on.get("log_followups") != 0 or on["commands"] > off["commands"]:
                raise ValueError(f"Extra lookup for {key}")
            if key[0] == "lookup-tools" and any(
                row["tokens"]["cached_input_tokens"] for row in (on, off)
            ):
                raise ValueError(f"Unexpected cache hit for {key}")
        if key[0] in ("runner", "isolated") and on["commands"] > off["commands"]:
            raise ValueError(f"Unexpected follow-up in final sample for {key}")
        if on["folded"] and on["result_bytes"] >= off["result_bytes"]:
            raise ValueError(f"Rewrite did not reduce output size for {key}")
    return pairs


def evaluate(pairs, stage, control, bypass=None):
    """Include every complete pair. Compare only within the same task family."""
    trials, noise = [], []
    for (s, case, _), pair in pairs.items():
        if s != stage and s != bypass:
            continue
        a, b = pair["off"], pair["on"]
        off, on = [cost(row["tokens"]) for row in (a, b)]
        if any(
            r.get("shell_filter") is not False
            or r.get("used_lookup") is not False
            or r.get("log_followups") != 0
            for r in (a, b)
        ):
            raise ValueError(f"Unexpected command or follow-up in {s} / {case}")
        if case == control or s == bypass:
            if a["result_bytes"] != b["result_bytes"] or b["folded"] or not off:
                raise ValueError(f"Invalid no-op control in {stage}")
            noise.append(on / off - 1)
        else:
            if not b["folded"] or a["result_bytes"] - b["result_bytes"] < 30 * 1024:
                raise ValueError(f"Insufficient reduction in {case}")
            trials.append((off, on, a["correct"] and b["correct"], b["commands"] > a["commands"]))
    total = sum(t[0] for t in trials)
    reduced = sum(t[1] for t in trials)
    ok = gate(trials, noise)
    print(
        f"{stage}: {sum(t[1] < t[0] for t in trials)}/{len(trials)} lower, "
        f"{total:.6f} -> {reduced:.6f}, {1-reduced/total:+.2%} savings. "
        f"Worst control swing {max(map(abs,noise)):.2%}. "
        f"Acceptance: {'PASS' if ok else 'FAIL'}."
    )
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path, nargs="?", default=DATA)
    path = parser.parse_args().path
    pairs = read_pairs(path)
    if path == DATA:
        searches = {"detail": 2, "middle": 2, "parameter": 2}
        expected = {
            "counts-cli": dict(pass400=2, pass600=2, pass800=2, quiet=2),
            "edit-bypass": {"edit-shipping": 2, "edit-stock": 2},
            "superseded": {"edit-shipping": 2, "edit-stock": 2},
            "edit-cli": {f"edit-{case}": 2 for case in ("quiet", "total", "shipping", "stock")},
            "bypass-cli": searches,
            "trial-auto": dict(searches, quiet=2),
            "trial-hint": searches,
            "trial-tools": dict(searches, pass100=1, pass300=1, quiet=2),
            "lookup-cli": searches,
            "lookup-tools": searches,
            "runner": {"pass100": 2, "pass300": 2, "detail": 2},
            "isolated": {"pass100": 1, "pass300": 1, "quiet": 1},
            "group-name": {"detail": 2},
            "pilot": {
                "pass100": 2,
                "pass300": 2,
                "project": 2,
                "quiet": 1,
                "detail": 1,
                "failure": 1,
                "slow": 1,
            },
        }
        if set(pairs) != {
            (s, c, i + 1)
            for s, cases in expected.items()
            for c, n in cases.items()
            for i in range(n)
        }:
            raise ValueError("Published sample is missing a scenario or round")
        for (stage, case, _), pair in pairs.items():
            if stage == "bypass-cli" and (
                pair["on"]["result_bytes"] != pair["off"]["result_bytes"]
                or any(r["folded"] or r["used_lookup"] for r in pair.values())
            ):
                raise ValueError(f"Expected original, unselected output in {case}")
        if not evaluate(pairs, "counts-cli", "quiet"):
            raise ValueError("Long test counts did not pass the savings gate")
        evaluate(pairs, "edit-cli", "edit-quiet", "edit-bypass")
    groups = defaultdict(list)
    for (stage, case, _), pair in pairs.items():
        groups[(stage, case)].append(pair)
    print(
        "Stage / scenario               pairs   off (est.)    on (est.)    delta    extra commands   interpretation"
    )
    for (stage, case), series in groups.items():
        off, on = [sum(p[mode]["estimated_credits"] for p in series) for mode in ("off", "on")]
        extra = sum(p["on"]["commands"] - p["off"]["commands"] for p in series)
        if stage == "superseded":
            note = "superseded, excluded"
        elif not all(p["on"]["folded"] for p in series):
            note = "control / bypass"
        elif any(p["on"]["commands"] > p["off"]["commands"] for p in series):
            note = "extra lookup"
        elif on >= off:
            note = "no saving"
        elif all(p["on"]["estimated_credits"] < p["off"]["estimated_credits"] for p in series):
            note = "lower estimate"
        else:
            note = "mixed"
        print(
            f"{stage:16} {case:12} {len(series):5}   {off:10.6f}   {on:10.6f}   {1-on/off:7.1%}   {extra:+}                {note}"
        )
    print(
        f"{len(pairs)} pairs checked. Estimates only. A positive percentage can occur even in a no-op control."
    )


if __name__ == "__main__":
    main()
