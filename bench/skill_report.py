"""Recompute paired skill results locally from whole-turn Codex usage events."""

import hashlib
import json
from pathlib import Path

if __package__:
    from .report import cost
else:
    from report import cost

BASE = Path(__file__).resolve().parent
DATA = BASE / 'results/skill.jsonl'
SKILL = BASE.parent / 'skills/compactecho-multiple-json-tickets-only/SKILL.md'
TESTED = '10d6496cb72e434e275103e77c4d810007c5d22975aa73714f4d0e05f127be64'
CASES = ['ms-parse', 'ce-selectors', 'bits-sequence', 'ms-format', 'ce-fields', 'bits-list']


def tokens(run):
    t = run['tokens']
    return t['input_tokens'] + t['output_tokens']


def credits(run):
    return cost(run['tokens'])


def load(path=DATA):
    pairs = [json.loads(line) for line in path.read_text(encoding='utf8').splitlines()]
    if [p['pair'] for p in pairs] != list(range(1, 26)):
        raise ValueError('Expected all 25 pairs in order')
    if [p['version'] for p in pairs] != [1]*3 + [2]*2 + [3]*12 + [4]*8:
        raise ValueError('Unexpected revisions')
    if [p['case'] for p in pairs[-6:]] != CASES:
        raise ValueError('Missing or reordered evaluation cases')
    if [p['kind'] for p in pairs[-8:]] != ['single', 'idle'] + ['batch'] * 6:
        raise ValueError('Incorrect control or batch labels')
    for p in pairs:
        if p['kind'] not in ('batch', 'idle', 'query', 'single'):
            raise ValueError('Unknown comparison')
        for side in ('off', 'on'):
            r = p[side]
            if any(type(r[k]) is not bool for k in ('available', 'loaded', 'nested', 'correct')):
                raise ValueError('Invalid outcome flag')
            if r['available'] is not (side == 'on') or (side == 'off' and r['loaded']):
                raise ValueError('Skill availability mismatch')
            if tokens(r) <= 0 or credits(r) <= 0 or r['execs'] < 0 or r['commands'] < 0:
                raise ValueError('Invalid usage')
            if p['kind'] in ('batch', 'single'):
                ok = all(r[k] is True for k in ('checked', 'scope', 'upstream', 'hidden'))
                if r['correct'] is not (ok and not r['nested']):
                    raise ValueError('Inconsistent verification results')
    return pairs


def compare(pairs):
    result = {}
    for label, measure in [('tokens', tokens), ('credits', credits)]:
        a, b = (sum(measure(p[s]) for p in pairs) for s in ('off', 'on'))
        result[label] = (a, b, 1-b/a, sum(measure(p['on']) < measure(p['off']) for p in pairs))
    return result


def main():
    pairs = load()
    if hashlib.sha256(SKILL.read_bytes()).hexdigest() != TESTED:
        print('The current skill differs from the measured revision.')
    print('Positive percentages indicate lower usage. Credits are estimates.')
    for v in range(1, 5):
        for kind in ('batch', 'idle', 'query', 'single', 'all'):
            group = [p for p in pairs if p['version'] == v and (kind == 'all' or p['kind'] == kind)]
            if not group or (kind == 'all' and v != 4):
                continue
            passed = sum(p['on']['correct'] and p['off']['correct'] for p in group)
            loaded = sum(p['on']['loaded'] for p in group)
            print(f'v{v} {kind}  read skill {loaded}/{len(group)}  both passed {passed}/{len(group)}')
            for label, (a, b, delta, wins) in compare(group).items():
                print(f'  {label}: {a:g} -> {b:g}  {delta:+.2%}  lower in {wins}/{len(group)}')
    print('Per-case input + output, same prompt with skill unavailable and available')
    for p in pairs[-6:]:
        print(f"{p['case']:16} {tokens(p['off']):8} {tokens(p['on']):8}")
    for p in pairs[-8:]:
        if p['on']['loaded'] != (p['kind'] == 'batch'):
            raise SystemExit('Automatic discovery differed from the reported sample.')
    if not all(p[s]['correct'] and not p[s]['nested'] for p in pairs[-8:] for s in ('off', 'on')):
        raise SystemExit('The measured revision has a failed check or nested call.')


if __name__ == '__main__':
    main()
