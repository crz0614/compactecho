# How much does folding passing tests save?

For a long, clean test list and a question about totals, the wrapper reduced estimated credits in the four final Codex CLI pairs below. The same test suite with a question about a particular case cost more overall. Use this selectively.

## Final CLI comparison

Each row aggregates two pairs. We reversed the order on the second pair. Credits are estimates for the entire short task, including cached input and follow-ups. The sample is too small for a general savings claim.

| Question | Output bytes per run, off → on | Estimated credits off → on, two runs | Change in estimated use |
|---|---:|---:|---:|
| Count passes and failures, 100 pytest cases | 8,401 → 768 | 1.086923 → 0.948855 | 12.7% lower |
| Count passes and failures, 300 pytest cases | 24,401 → 770 | 1.551163 → 0.872648 | 43.7% lower |
| Name the first passing test, 100 pytest cases | 8,401 → 768 | 0.821658 → 0.868598 | 5.7% higher |

All 12 final answers were correct. Each ran the test suite once with no extra command on the wrapped side. The two 100-case count comparisons ranged from 5.8% to 18.7% lower. Prompt caching was not controlled in the CLI. In a pilot quiet-mode control both sides returned the same 180 bytes and the estimate still differed by 15.9%. The smaller effects are hard to distinguish from ordinary variation.

## What changed during testing

[The recorded sample](results/codex.jsonl) contains 21 pairs across four stages. The stages are different experiments. Do not combine them into a single percentage.

- **pilot** included 100 and 300 passing cases, a slow Vitest case, one intentional failure, quiet pytest, a test name lookup and CompactEcho's original 29 Vitest tests. The failure remained visible and the slow case was identified. A missing test name prompted another read and raised estimated cost 30.4%. The 29-test project averaged 7.8% higher estimated use, so the standalone runner now skips reductions below 2 KiB.
- **group-name** added a label for shared parameterized names. Two more lookups still triggered extra commands.
- **runner** kept both original boundary rows as well. The extra reads disappeared in both name lookups. The table reports the full CLI sample for this revision.
- **isolated** used a small [Codex app-server](https://learn.chatgpt.com/docs/app-server) tool loop with no cached input, just one call to the prepared tests and identical answer lengths. Input tokens fell from 2,486 to 695 for 100 cases and 6,305 to 694 for 300 cases. Quiet output gave exactly 482 input tokens both ways. This isolates the tool result from most session overhead. Everyday agent sessions include additional context and tool turns.

## Accounting

The CLI harness reads the final `turn.completed.usage` event. The isolated harness uses the thread's total token snapshot. Both include output tokens once, including reasoning. We use the [OpenAI standard rate card](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business) for GPT-6.2 Sol recorded with this sample.

```text
estimated credits = (50 × (input − cached) + 2.5 × cached + 250 × output) / 1,000,000
estimated reduction = 1 − sum(enabled credits) / sum(disabled credits)
```

We could not verify per-thread debits. Account-wide percentages include other activity. The estimates do not measure weekly allowance, actual billing, another provider, or how many extra projects someone could finish. Do not extrapolate these short tasks to long coding sessions. Some runtimes also truncate tool output. The byte counts describe captured output, which may differ from model-visible text.

## Reproduce

CI runs Node tests, the build, a CLI demo, and a real synthetic pytest smoke test, then checks the saved pairs without any model credentials. The summary distinguishes live pytest output from recorded Codex usage. To check just the data locally with Python 3.9+ use

```sh
python3 bench/report.py
```

To exercise the formatter locally, install pytest 8.4.2 in a virtual environment and run `python3 bench/smoke.py`. This uses Node.js and local pytest only.

**Optional live benchmark.** These commands consume Codex usage. Review your plan and the rate assumptions first. Use a compatible signed-in Codex CLI, Node.js, npm dependencies from `npm ci`, Python with pytest on PATH, and a trusted checkout with unmodified tests. The sample used Codex CLI 0.180.0-alpha.5.1. The isolated tool API is experimental. A guard checks ordinary usage availability before each turn. It cannot enforce a monetary cap or account for concurrent work. Output files must be new.

```sh
python3 bench/measure.py --live --cases pass100 pass300 detail --rounds 2 --output /tmp/ce-cli.jsonl
python3 bench/report.py /tmp/ce-cli.jsonl
python3 bench/isolated.py --live --output /tmp/ce-tools.jsonl
python3 bench/report.py /tmp/ce-tools.jsonl
```

Fixtures are temporary. The optional `project` case copies the original analyzer source and tests from the current checkout. The saved records omit raw logs, paths, account and thread identifiers, commands and responses. Model requests still transmit the task and test output to the selected provider. CLI configuration, local instructions and server-side caches can change results. The optional Claude hook has no measured subscription result.
