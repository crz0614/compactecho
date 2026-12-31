# Same-file coding batches

Each of six batches paired two proposed changes in a real codebase. These are benchmark tickets, independent of upstream maintainers. Each arm used a fresh copy without Git metadata. No patches were proposed upstream. The model saw the two requirements and the project's test command. Separate acceptance scripts stayed outside the checkout.

| Method | Verified batches | Estimated credits | Matched source bytes | Repeated bytes |
| --- | ---: | ---: | ---: | ---: |
| Two independent invocations on the same working tree | 6/6 | 8.221805 | 18,342 | 5,947 |
| One plain request containing both tickets | 6/6 | 4.575820 | 13,013 | 0 |
| Early combined brief with a diff request | 6/6 | 6.215292 | 24,682 | 0 |
| Same plus initial snapshot | 6/6 | 5.604967 | 30,189 | 1,792 |
| Third draft with a reread instruction | 6/6 | 4.785280 | 44,372 | 15,975 |
| Third draft plus compact snapshot | 6/6 | 5.050895 | 46,344 | 17,947 |
| Final combined brief, selective reads | 6/6 | 4.733970 | 8,585 | 0 |

The final method used less estimated credit than two independent runs in all six batches (18.1% to 52.1%, pooled 42.42%). Batching avoids a second session startup and a second mandatory test invocation. The experiment cannot isolate the contribution of fewer source reads. Against a plain combined request, the tool won three of six and used 3.46% more in aggregate. Compared with manual grouping, the tool used 2,725 fewer uncached input tokens, 108,960 more cached input tokens and 88 more output tokens. At the sampled rates this adds 0.158150 estimated credits. Use existing manual grouping where available.

## Offline check

Run `python3 bench/work_report.py` and `python3 -m unittest bench.test_work` at the repository root. The report checks 42 records, token accounting, byte bounds and quality flags in [work.jsonl](../results/work.jsonl). It includes every measured arm. CI checks recorded data without using a model. Full prompts, private event streams, source archives and candidate patches are excluded.

The comparison against separate invocations requires six lower estimates, all checks passing in both arms, fewer repeated bytes in aggregate and a pooled reduction above both 5% and the largest observed drift in the older quiet-count control (20.05%). That historical control is from a different task. It is no substitute for replication. Each arm ran once per batch. We refined the prompt on these tasks, ran the final version later, and did not control cache reuse, elapsed time or concurrent work. No claim extends to single edits, long threads, unrelated projects, or subscription debits.

## Reproduce the tasks

Use clean disposable copies of the following sources. Keep this directory **outside** those copies. The matching JSON contains the target, both requests and the requested check. A file with the same stem and a Python or Node extension holds additional checks.

| Cases | Source and dependencies | Independent regression check |
| --- | --- | --- |
| ce-fields, ce-selectors | [CompactEcho 0.4](https://github.com/crz0614/compactecho/tree/846cde7674528fc9b8cef3e3d17a596aa81fa1ad) with npm ci | All 64 Vitest tests |
| ms-parse, ms-format | [vercel/ms 2.1.3](https://github.com/vercel/ms/tree/2.1.3) using Mocha 10.8.2 and expect.js 0.3.1 | 49 tests from tests.js |
| bits-sequence, bits-codec | [boltons 24.0.0](https://pypi.org/project/boltons/24.0.0/) with pytest 8.4.2 | 14 mathutils tests and doctests |

Source archive SHA-256 for ms is `272d3244fbe595576551031a5bcbc3683729ba3b77f9679f9b5b5e4ccb23ae1c`. For boltons it is `7153feccaea1ff2e1472f68d4b57fadb796a2ee49d29f638f1c9cd8fb5ebd916`.

1. Preview a job using `node /path/to/compactecho/bin/compactecho-work.mjs /path/to/cases/ms-parse.json`. The [example](example) splits one case into two input files. The six measured final runs used a single manifest with two requirements. Splitting them into separate files reproduced each prompt byte for byte in offline replay.
2. Live runs consume usage. Only in a trusted checkout, add `--run` before the files to start Codex. For a plain comparison use the single-ticket format from [plan.mjs](../../bin/work/plan.mjs), replacing the ticket with both requirements joined by one newline. For the split comparison issue them in order as two fresh sessions with the first edit retained and the same check each time. Resolve python3 to the interpreter with pytest installed. We used an absolute virtual-environment interpreter after an early two-invocation pilot failed to find pytest. Both pilot invocations were excluded and both tickets rerun.
3. Check the scope and copy only the edited target onto a clean original. Run the untouched regression suite and matching acceptance test from this checkout, for example `node /path/to/cases/ms-parse.mjs` or `python3 -IB /path/to/cases/bits-codec.py`. The original must fail the new checks. The recorded grader checked file contents and modes except Vitest's generated results cache. Both arms must run the requested check successfully. Independent acceptance covers the final combined state.

The separate Antigravity exercise in `bits-fresh.json` targeted boltons strutils after prompt selection. Its two fixes passed 42 original tests and two new checks. This was an implementation check only, excluded from all Codex totals.

## Measurement

The sample used Codex CLI 0.180.0-alpha.5.1 with GPT-6.2 Sol, low reasoning, standard speed, ephemeral sessions and a workspace-write sandbox. User configuration, hooks, memories, subagents and web search were disabled. A test launcher fixed these settings for each arm and captured CLI usage events. Normal use inherits the user's settings. Final CLI runs also had to exit successfully. The two-file entry point and stricter event checks were added afterwards and tested by replaying those six streams locally.

Totals cover 48 complete Codex invocations from the 42 batches. The [OpenAI rate card](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business) used here assigns 50, 2.5 and 250 credits per million uncached input, cached input and output tokens respectively. This estimates usage for the coding runs alone. Development, other assistants and the pilot are outside the comparison.

[Source matching](../../bin/work/plan.mjs) counts original UTF-8 lines identified by unique three-line runs with at least two substantive lines and 50 bytes. It merges overlapping matches within one output and counts a matched line again when it appears in a later output. Attachments count as an initial read. This misses line-numbered, partial, modified and repeated-within-output text. Zero means no detectable repeat under this rule. A source match is independent of the provider's prompt cache.
