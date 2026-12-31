"""Audit per-call counters for the two cache regressions. No API or model calls."""
import hashlib
import json
from pathlib import Path

if __package__:
    from .report import cost
else:
    from report import cost

BASE = Path(__file__).resolve().parent
CASES = {'bits-small': 'cn', 'ms-new': 'us'}
PROMPTS = {
    'cn': '请完成 tickets/1.json 和 tickets/2.json 两份开发工单。只修改指定的目标文件，按要求测试，简短报告。',
    'us': 'Implement both tickets in tickets/1.json and tickets/2.json. Edit only the specified target file, run the requested tests and report briefly.',
}


def amount(run, first_cache=None):
    """Price the complete turn. Optional substitution affects first-call cache only."""
    values = []
    for i, (inputs, cached, outputs) in enumerate(run['calls']):
        if i == 0 and first_cache is not None:
            cached = first_cache
        values.append(cost(dict(input_tokens=inputs, cached_input_tokens=cached, output_tokens=outputs)))
    return sum(values)


def tokens(run):
    return sum(i + o for i, _, o in run['calls'])


def read():
    rows = [json.loads(line) for line in (BASE / 'results/after-read.jsonl').read_text().splitlines()]
    expected = {(case, phase, i) for case in CASES for phase in ['probe', 'trial', 'fix', 'git']
                for i in range(1, {'probe':2, 'git':3}.get(phase, 5))}
    for row in rows:
        key = (row['case'], row['phase'], row['trial'])
        if key not in expected:
            raise ValueError(f'Unexpected or duplicate case {key}')
        expected.remove(key)
        req = CASES[row['case']]
        if row['request'] != req or row['prompt'] != hashlib.sha256(PROMPTS[req].encode()).hexdigest():
            raise ValueError('Prompt mismatch')
        for arm in ['off', 'on']:
            r = row[arm]
            active = arm == 'on' and row['phase'] != 'probe'
            if r['invoked'] is not active or r['loaded'] != (r['hook_bytes'] > 0) or r['loaded'] and not active:
                raise ValueError('Unexpected activation')
            if not r['calls'] or not amount(r) or r['nested']:
                raise ValueError('Invalid counters or nested invocation')
        if row['on']['calls'][0][0] != row['off']['calls'][0][0]:
            raise ValueError('First input length changed')
    if expected:
        raise ValueError('Incomplete evaluation')
    for case in CASES:
        for version in ['trial', 'fix', 'git']:
            order = sorted(r['first'] for r in rows if r['case'] == case and r['phase'] == version)
            if order != (['off', 'on'] if version == 'git' else ['off', 'off', 'on', 'on']):
                raise ValueError('Unbalanced comparison')
    return rows


def compare(group, metric, equal_cache=False):
    off, on = [], []
    for p in group:
        args = [min(p[s]['calls'][0][1] for s in ('off', 'on'))] if equal_cache else []
        off.append(metric(p['off'], *args))
        on.append(metric(p['on'], *args))
    return sum(off), sum(on), 1 - sum(on) / sum(off), sum(b < a for a, b in zip(off, on))


def passed(pair):
    return all(pair[side][k] for side in ['off', 'on'] for k in ('hidden', 'checked', 'scope', 'upstream'))


def main():
    rows = read()
    for phase in ['probe', 'trial', 'fix', 'git']:
        print(phase)
        for name in [*CASES, 'all']:
            group = [p for p in rows if p['phase'] == phase and name in (p['case'], 'all')]
            print(f"{name}  passed {sum(map(passed, group))}/{len(group)}")
            for label, metric, equal in [('tokens', tokens, False), ('credits', amount, False),
                                         ('first cache matched, hypothetical', amount, True)]:
                a, b, delta, wins = compare(group, metric, equal)
                print(f"  {label}  {a:.6f} -> {b:.6f}  reduction {delta:.2%}  lower {wins}/{len(group)}")
    final = [p for p in rows if p['phase'] in ('fix', 'git')]
    for title, pairs in [('All final pairs', final), ('ms English', [p for p in final if p['case'] == 'ms-new']),
                         ('boltons Chinese', [p for p in final if p['case'] == 'bits-small']), ('Equal first-cache pairs', [
            p for p in final if p['off']['calls'][0][1] == p['on']['calls'][0][1]])]:
        if pairs:
            for label, metric, equal in [('tokens', tokens, False), ('credits', amount, False),
                                         ('equalized first cache', amount, True)]:
                a, b, reduction, wins = compare(pairs, metric, equal)
                print(f'{title} {label}  {a:.6f} -> {b:.6f}  reduction {reduction:.2%}  lower {wins}/{len(pairs)}')
    swapped = sum(amount(p['on'], p['off']['calls'][0][1]) < amount(p['off'], p['on']['calls'][0][1])
                  for p in final)
    print(f'Hypothetical first-cache swap, lower in {swapped}/{len(final)}')
    print('Per-pair estimated credits and initial cached input')
    for p in final:
        a, b = p['off'], p['on']
        print(p['phase'], p['case'], p['trial'], p['first'], f"{amount(a):.6f} -> {amount(b):.6f}",
              a['calls'][0][1], b['calls'][0][1])
    if not all(passed(p) and p['on']['loaded'] for p in final):
        raise SystemExit('Incomplete coverage or failed acceptance')
    print('Targeted regression sample only. This does not grant release approval.')


if __name__ == '__main__':
    main()
