"""Recompute whole-turn results and the merge decision without invoking Codex."""
import argparse
import hashlib
import json
from pathlib import Path

if __package__:
    from .report import cost
else:
    from report import cost

ROOT = Path(__file__).resolve().parent
HOOK = ROOT.parent / 'hooks' / 'compactecho-on-demand'
MEASURED = {
    'hook.mjs': 'ac9284ea755e9cfebca9a7f56c9a440cc93ea006c79c01eda4319a5d6bef4d44',
    'SKILL.md': '948b2bb39154f8083cae4eb8d08f52b6992f9dc1db646931edd467190b6e03ed',
    'route.mjs': '4e94da17ef96ff97b0f494bc82e979eedc30f673bb392b78fdfce3f78a47c391',
}


def tokens(t):
    return t['input_tokens'] + t['output_tokens']


def summary(pairs, metric):
    a, b = zip(*[(metric(p['off']['tokens']), metric(p['on']['tokens'])) for p in pairs])
    return sum(a), sum(b), 1 - sum(b) / sum(a), sum(x > y for x, y in zip(a, b))


def read():
    data = (ROOT / 'results' / 'ondemand.jsonl').read_text(encoding='utf8')
    pairs = [json.loads(line) for line in data.splitlines()]
    cases = {'ce-new', 'ms-new', 'bits-small'}
    expected = {(case, req, n, 'batch') for case in cases for req, n in (('cn', 1), ('us', 2))}
    expected.update(('ms-parse', req, 1, req) for req in ('idle', 'single', 'query'))
    expected.update([('ms-parse', 'idle', 2, 'idle'), ('bits-new', 'us', 1, 'oversize')])
    for phase in ('hold', 'lite'):
        rows = [p for p in pairs if p['phase'] == phase]
        keys = {(p['case'], p['request'], p['trial'], p['kind']) for p in rows}
        if keys != expected or len(keys) != len(rows):
            raise ValueError('Incomplete or duplicate real-project pair')
        for case in cases:
            if {p['first'] for p in rows if p['case'] == case} != {'on', 'off'}:
                raise ValueError('Unbalanced pair order')
    if len(pairs) != 29 or sum(p['phase'] == 'noise' for p in pairs) != 3:
        raise ValueError('Missing pilot or A/A measurement')
    for p in pairs:
        for side in ('off', 'on'):
            r = p[side]
            configured = side == 'on' and p['phase'] != 'noise'
            hit = configured and p['kind'] == 'batch'
            if r['invoked'] is not configured or r['loaded'] is not hit or (r['bytes'] > 0) != hit:
                raise ValueError('Unexpected hook trigger')
            if not cost(r['tokens']) or r['nested']:
                raise ValueError('Invalid model usage')
            if p['kind'] in ('batch', 'oversize', 'single'):
                if r['pass'] != all(r[k] for k in ('checked', 'upstream', 'hidden', 'scope')):
                    raise ValueError('Inconsistent acceptance result')
    return pairs


def evaluate(rows):
    tests = [p for p in rows if p['phase'] == 'lite']
    work = [p for p in tests if p['kind'] == 'batch']
    misses = [p for p in tests if p['kind'] != 'batch']
    noise = max(abs(1 - cost(p['on']['tokens']) / cost(p['off']['tokens']))
                for p in rows if p['phase'] == 'noise')
    return {
        'measured revision': all(hashlib.sha256((HOOK / file).read_bytes()).hexdigest() == sha
                                  for file, sha in MEASURED.items()),
        'all final checks': all(p[s]['pass'] for p in tests for s in ('off', 'on')),
        'identical first input on misses': all(p['on']['first_input'] == p['off']['first_input'] for p in misses),
        'equal idle turn totals': all(tokens(p['off']['tokens']) == tokens(p['on']['tokens'])
                                       for p in misses if p['kind'] == 'idle'),
        'every coding pair improves both metrics': all(summary(work, m)[3] == len(work) for m in (tokens, cost)),
        'pooled credit drop >=10% and above largest A/A swing': summary(work, cost)[2] >= 0.10
            and summary(work, cost)[2] > noise,
        'mixed credit drop': summary(tests, cost)[2] > 0,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--require-stable', action='store_true', help='Exit 1 if any release condition is unmet')
    options = parser.parse_args()
    rows = read()
    for phase in ('pilot', 'noise', 'hold', 'lite'):
        for kind in ('batch', 'idle', 'single', 'query', 'oversize', 'all'):
            group = [p for p in rows if p['phase'] == phase and (kind == 'all' or p['kind'] == kind)]
            if not group or phase == 'noise' and kind == 'all':
                continue
            passed = sum(p['off']['pass'] and p['on']['pass'] for p in group)
            print(f'{phase} {kind}   both passed {passed}/{len(group)}')
            for name, metric in [('tokens', tokens), ('estimated credits', cost)]:
                a, b, delta, wins = summary(group, metric)
                print(f'  {name} {a:g} -> {b:g}  {delta:+.2%} lower in {wins}/{len(group)}')
    print('Final first request, input / cached input before and after')
    for p in rows:
        if p['phase'] == 'lite':
            counters = [f"{p[s]['first_input']} / {p[s]['first_cached']}" for s in ('off', 'on')]
            print(p['case'], p['request'], p['trial'], ' -> '.join(counters))
    gates = evaluate(rows)
    for label, ok in gates.items():
        print('PASS' if ok else 'HOLD', label)
    print('Eligible for review' if all(gates.values()) else 'Keep off main')
    if options.require_stable and not all(gates.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
