# Test lookups and measured usage

**For an existing report, search the file locally.** The [offline lookup](../plugins/compact-tests/README.md) runs without a model or another test execution. If you start a Codex session to ask the question, that session still uses your allowance.

## Experimental Codex skill

[Cache regression follow-up](after-read.md) · [On-demand comparison](ondemand.md) · [Earlier catalog comparison](skill.md) · [Offline release check](ondemand_report.py)

## Version 0.5

See [same-file coding batches](projects/README.md) for the seven comparisons, including the manual baseline. Recalculate locally with `python3 bench/work_report.py`.

## Version 0.4

Use **local lookup** for individual names. Use **`--totals`** only when an agent needs counts from an already verbose, long pytest run. Keep the ordinary command for edits. The standalone wrapper has no global installation step and an unmarked command passes output through.

| Task | Pairs | Standard credits off → on (estimated) | Result |
|---|---:|---:|---|
| Count successful and failed tests, 400–800 cases | 6 | 5.68621 → 2.53850 | 55.4% lower, all six lower |
| Count controls, 180 bytes both ways | 2 | 0.77634 → 0.92732 | 19.4% higher, no folding |
| Look up an individual name, original output both ways | 6 | 2.48302 → 2.69774 | 8.6% higher, no folding |
| Edit code, verify it and report counts | 6 | 4.223595 → 3.509038 | 16.9% lower, 2/6 lower |
| Edit controls, quiet output | 2 | 1.17570 → 1.17534 | 0.03% lower, no folding |
| Edit controls, original verbose output | 4 | 4.20376 → 3.53880 | 15.8% lower, no folding |

The count and edit rows use the compressed test command on the enabled side. Control rows use the original output on both sides. These were separate, short `codex exec` sessions on GPT-6.2 Sol at standard speed, using the low reasoning setting, CLI 0.180.0-alpha.5.1 and pytest 8.4.2. The harness turns off user config, hooks, subagents, web search and memories. It captures the whole CLI turn including tool use. It cannot reproduce every long-lived editor thread. No subscription percentage or per-thread debit was available. Estimate with the rates below.

### Why the old lookup got more expensive

The 0.3 selector trial had **3,006 additional uncached input tokens** (+0.150300 estimated credits), 4,788 additional cached tokens (+0.011970) and 73 fewer output tokens (−0.018250). Total increase was 0.144020, or 5.76%. All answers were correct and neither side did extra log reads. The enabled prompt included selector instructions. The two largest increases accounted for more than the net increase. The records do not isolate prompt changes, model choices or caching as the cause.

In 0.4 we replayed the six original requests with identical prompts, no selector instructions, and 50,406 captured bytes on each side. Uncached input still grew 4,213 tokens. All 12 answers were correct. Individual changes ranged from 1.3% lower to 19.8% higher. For the quiet count controls the wrapped side also measured higher twice. This may include systematic differences. Neither equal stdout nor command count guarantees equal model input. We never subtract those differences to improve the reported result.

For a deterministic answer outside the agent, `python3 bench/lookups.py` replays all six original requests locally, both with a fresh run and against the saved file. It checks expected answers with opaque suffixes, exactly one suite execution, and byte-identical output in pass-through mode. It does not send model requests. Starting an agent to run this command would still consume usage.

### How to interpret the long tests

- We fixed the prompt and script name across paired runs. Order reversed in round two. All count pairs ran once per side with two shell commands, correct answers and no follow-up reads. Whole-turn uncached input dropped from 99,359 to 36,405 tokens. The smallest reduction in estimated cost was 48.9%, the largest 61.6%. These numeric pytest IDs are unusually compressible. No comparison with native quiet mode is implied.
- Coding tasks required one small Python fix (total, shipping or stock) and a 600-case run. We checked the edited file, original tests and launcher, exit code, answer and reported pass count. The first four shipping and stock pairs had weak coverage of cheap shipments and overselling. They remain under `superseded` and are excluded even where their estimates were favorable. We reran both tasks after adding negative controls. The first corrected retest loaded the earlier launcher before the explicit totals flag was introduced. Its four pairs returned the original verbose output on both sides and are marked `edit-bypass`. We include them as additional controls in the editing gate. We reran the four pairs with `--totals` verified. New live trials stop on a missing expected fold. Four of six active editing pairs cost more (0.59% to 1.65% higher). One 50.93% drop accounts for most of the pooled reduction. A verbose pass-through control fell 47.36% without any compression.
- CI recomputes the recorded estimates. A category passes only with at least six pairs, two controls, correct answers, no extra commands, a lower estimate in every pair, and a pooled reduction greater than both 5% and the largest absolute relative control change. CI requires the count category to pass. It reports the editing category separately. This is a release rule for a narrow workload, not a statistical guarantee or a feedback loop in the user's agent.
- The count measurement used the same compacted output now requested with `--totals`. The script hides this implementation detail from the model. Local regression tests exercise the shipped flag and verify each range and private log. The guard requires at least 30 KiB saved. The 0.3 formatter remains available via `--compact`. Neither option is automatically added to any agent.

The new sample has 30 pairs including the four superseded comparisons. The previous 57 pairs are preserved. To check it without calling a model, run `python3 bench/report.py`. The following optional commands **consume subscription usage**. Use the environment and account precautions in Reproduce below.

```sh
python3 bench/measure.py --live --rounds 2 --cases quiet pass400 pass600 pass800 --output /tmp/ce-counts.jsonl
python3 bench/measure.py --live --rounds 2 --cases detail middle parameter --output /tmp/ce-bypass.jsonl
python3 bench/measure.py --live --rounds 2 --cases edit-quiet edit-total edit-shipping edit-stock --output /tmp/ce-edits.jsonl
```

## Version 0.3

We tested three questions with opaque answers, twice each with the order reversed. Find the first passing function, find the middle function by prefix, and find an individual parameter by prefix. Each question ran with and without the wrapper. The six wrapped CLI runs all used the requested selector, answered correctly, ran the suite once and made no follow-up log reads.

| Scope, six pairs each | Estimated credits off → on | Observed change |
|---|---:|---:|
| Codex CLI, including selector instructions and session overhead | 2.50030 → 2.64432 | 5.8% higher |
| Small Codex tool loop with fixed selectors and zero cached input | 0.89820 → 0.24870 | 72.3% lower |

The two results answer different questions. Test output dropped from 50,406 to 4,066 bytes in each comparison. Total CLI input grew from 262,482 to 270,276 tokens. The CLI estimate rose in five out of six pairs. The smaller loop used 17,164 versus 4,174 input tokens and 160 output tokens each way. It isolates the effect of returning only matches. The harness supplied only the requested ordinal or literal prefix, never the hidden answer suffix. It excludes the cost of choosing a selector in a full agent session. **The tests do not establish subscription savings in daily Codex use.**

[The records](results/codex.jsonl) cover 36 new pairs and 21 earlier pairs. The five new stages are separate experiments.

- **trial-auto** tested a format keeping every ID or an exact consecutive range. A middle-name question still triggered one additional log read. Two quiet controls changed the estimate by 9.0% in aggregate despite identical output sizes.
- **trial-tools** tested this format in a minimal context. The two quiet controls each had identical token counts.
- **trial-hint** gave the CLI an optional hint. None of six agents used a selector. These first three trials predate the stricter default size guard.
- **lookup-cli** required agents to choose a selector. The first-name pairs cost 3.9% more, the middle names 11.6% more and parameter lookups 2.1% more. Small samples and cache differences limit inference.
- **lookup-tools** exercised the same selectors in a minimal context. One local harness error interrupted collection during development. After repair we resumed at that missing invocation, retaining all completed measurements. Only complete paired turns are scored.

The standalone automatic formatter now requires at least 2 KiB saved and output no larger than one third of the original. This is a conservative byte threshold. Mixed IDs that miss this threshold stay untouched. Focused lookups only need the 2 KiB condition. The format is local and opt-in. GitHub CI exercises output behavior on every push and rechecks the saved data. It never submits a model request.

## Historical measurements from version 0.2

For a long, clean test list and a question about totals, the wrapper reduced estimated credits in the four final Codex CLI pairs below. The same test suite with a question about a particular case cost more overall. Use this selectively.

### Earlier CLI comparison

Each row aggregates two pairs. We reversed the order on the second pair. Credits are estimates for the entire short task, including cached input and follow-ups. The sample is too small for a general savings claim.

| Question | Output bytes per run, off → on | Estimated credits off → on, two runs | Change in estimated use |
|---|---:|---:|---:|
| Count passes and failures, 100 pytest cases | 8,401 → 768 | 1.086923 → 0.948855 | 12.7% lower |
| Count passes and failures, 300 pytest cases | 24,401 → 770 | 1.551163 → 0.872648 | 43.7% lower |
| Name the first passing test, 100 pytest cases | 8,401 → 768 | 0.821658 → 0.868598 | 5.7% higher |

All 12 final answers were correct. Each ran the test suite once with no extra command on the wrapped side. The two 100-case count comparisons ranged from 5.8% to 18.7% lower. Prompt caching was not controlled in the CLI. In a pilot quiet-mode control both sides returned the same 180 bytes and the estimate still differed by 15.9%. The smaller effects are hard to distinguish from ordinary variation.

### What changed during early testing

[The recorded sample](results/codex.jsonl) includes the first 21 pairs across four early stages. The stages are different experiments. Do not combine them into a single percentage.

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
python3 bench/measure.py --live --cases detail middle parameter --rounds 2 --require-lookup --output /tmp/ce-cli.jsonl
python3 bench/report.py /tmp/ce-cli.jsonl
python3 bench/isolated.py --live --focused --output /tmp/ce-tools.jsonl
python3 bench/report.py /tmp/ce-tools.jsonl
```

Fixtures are temporary. The optional `project` case copies the original analyzer source and tests from the current checkout. The saved records omit raw logs, paths, account and thread identifiers, commands and responses. Model requests still transmit the task and test output to the selected provider. CLI configuration, local instructions and server-side caches can change results. The optional Claude hook has no measured subscription result.
