# Cache regression follow-up

[中文结论](#中文结论) · [Prior measurements](ondemand.md) · [Per-call counts](results/after-read.jsonl) · [Offline report](after_read_report.py)

**Targeted result only.** The two earlier regressions both improved in six repetitions each. The revised route added nothing to the first model input. It waited until both requested tickets had been read and attached the reviewed target once. Model calls fell from 64 to 40. Keep the experiment off by default pending broader testing.

| Same request, fresh starting files | Pairs | Tokens off → on | Token reduction | Estimated credits off → on | Credit reduction |
|---|---:|---:|---:|---:|---:|
| ms 2.1.3 · English | 6 | 512,182 → 312,397 | 39.01% | 4.76417 → 3.68835 | 22.58% |
| boltons 24.0.0 · Chinese | 6 | 546,837 → 339,845 | 37.85% | 4.99736 → 4.01402 | 19.68% |
| **Both cases** | **12** | **1,059,019 → 652,242** | **38.41%** | **9.76153 → 7.70236** | **21.09%** |

All 24 final sessions passed file scope, the shared command, regression checks and independent behavioral acceptance. Each case used four pairs of extracted project copies and two more pairs in local Git repositories with the same tracked baseline in both arms. No upstream repository was modified. The Git-only credit reduction was 17.56% across four pairs.

**Cache sensitivity.** The nine pairs with equal initial cached token counts used 14.00% fewer estimated credits. Three other pairs received more cached tokens on the enabled side. Attributing the smaller first cached count to both arms of every pair gives a hypothetical 14.49% reduction. Swapping their initial cache counts would leave ten of twelve pairs ahead. Both recalculations hold subsequent calls fixed. Neither changes the observed result or guarantees the next run.

The earlier deferred trial on the same cases had two credit increases on boltons. The second version restricted the read match to the exact command arguments and output, checked for a Git checkout and revised the verification instructions. We changed those together, so their individual effects were not isolated. In the separate both-off probe, estimates varied by 9.61% on boltons and 0.04% on ms. No pair was dropped. This is a regression check on two known tasks, not a general savings estimate.

## 中文结论

旧版本中，ms 英文和 boltons 中文两组估算额度分别多花 29.84% 和 15.88%。两次都先测开启侧。开启侧首轮少命中 4,096 个缓存 Token，按同一费率折算相差 0.19456，足以解释两次反增。后续同一请求交换顺序，两侧都出现过更高的缓存命中量。计数无法确定服务端为何复用特定缓存。

新方案首轮不注入内容。等 Codex 实际读到两份授权工单，钩子核对命令和返回内容，再附上事先允许的目标文件版本，最多一次。没有 Git 元数据的项目会提示跳过 Git 命令。普通请求不读取技能正文。文件内容有变化时，旧授权失效。

最终两项各复测 6 对，合计 24 次编码会话，全部通过验收。12 对实测 Token 均减少，估算额度也均下降。首轮缓存相同的 9 对，合计估算额度下降 14.00%。若仅对调首轮缓存量再算，有 2 对可能反增。当前只验证了原先出问题的两项，保留在实验分支，不全局启用。

新入口需要明确允许发送指定源码，并绑定文件版本。仅在受信任的项目副本中试用。不要同时启用旧版。下方离线命令可复算，不会调用模型。

## What changed

The [earlier experiment](ondemand.md) added the instructions and job data when the prompt arrived. Both regressions ran the enabled session first. Its first request had 196 extra input tokens for boltons or 210 for ms. The disabled session got 13,312 cached tokens, the enabled one got 9,216. Repricing 4,096 tokens from cached to fresh at [standard rates](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business) adds 0.19456 estimated credits. The original net increases were 0.10370 and 0.16602. The cache difference alone was large enough to account for those increases.

[Cache reuse depends on a matching prefix](https://developers.openai.com/api/docs/guides/prompt-caching). The counters show how many tokens were reused. They do not reveal which part of the prompt differed or why a particular cache entry was available. Equal token counts cannot prove identical tokens. During the first deferred trial on boltons, either arm could receive 13,952 cached tokens while the other got 9,216. In both examples the session run second got the higher number. This small sample cannot establish a universal order effect.

The [new option](../hooks/compactecho-after-read/) waits for both ticket reads. The prompt hook returns **zero model-visible bytes**. After two exact ticket reads, the [PostToolUse hook](https://developers.openai.com/codex/hooks/) supplies the short skill body and the previously approved source version once. It leaves tool commands and their output intact. It can save a separate source read. It cannot select a server-side cache entry. The final revision also checks for Git metadata in the directory tree to avoid asking for Git operations on extracted archives. The pilot's failed `git diff --check` returned 7,437 characters and a failed assertion led to another test run. We retained both in the measured totals.

## Scope and safeguards

Use only for an explicitly reviewed, small target in a trusted project. Both job files must pass the earlier [compatibility checks](ondemand.md#candidate-behavior). Approval is tied to the project, target, exact shared command and source digest. This mode **sends that source to the model**. A changed target needs a new preview and review. Never authorize sensitive files, secrets, untrusted tickets or a project with conflicting edits. A recognized match requires a plain `cat` of each of the two named tickets, or a combined read in either order, with exactly matching stdout. Unsupported reads, mismatches and missing approval silently leave the normal conversation alone.

The hook writes only short-lived fingerprints and empty flags in a private temporary directory keyed by session and turn. The claim uses exclusive creation to avoid duplicate injection. Stop and Interrupt remove the state for that turn. After a crash or missing cleanup event stale fingerprints can remain. They expire on the next event for that turn after 15 minutes. Node startup, filesystem reads and a prompt-time eligibility check still have local cost. There is no second model session and no prewarming request.

## Reproduction

From the repository root, offline checks need Node.js and Python 3. The first command runs hook tests. The second recalculates each pair and the first-cache sensitivity analysis. Neither calls a model.

```sh
node --test bench/check_ondemand.mjs bench/check_after_read.mjs
python3 bench/after_read_report.py
```

For an isolated preview only, point `project` at the reviewed ms 2.1.3 folder. This prints the configuration with absolute paths. Keep it out of source control. Do not install alongside the previous prompt hook.

```sh
node hooks/compactecho-after-read/config.mjs --allow-source "$project" index.js 'node node_modules/mocha/bin/mocha.js tests.js --reporter dot'
```

If reproducing locally, use a clean disposable project and review the printed `.codex/hooks.json` in Codex before enabling it. The underlying skill stays outside the catalog. No account or global configuration change is required by the generator.

- Use the [previous setup](ondemand.md#method-and-limits) and exactly the [ms-new English and bits-small Chinese cases](projects/ondemand/). The user text, model, effort, command, working path and starting files were held constant within each pair. Each arm started a fresh isolated Codex session. Runs of different pairs overlapped. The harness recorded events with a test wrapper around the same route and a diagnostic PostModelRequest hook on both sides. No captured commands or prompts are in the ledger.
- The [counter ledger](results/after-read.jsonl) retains all phases. `probe` observed both arms with the skill off. `trial` tested the first deferred implementation. `fix` used the revised read matching, a Git hint when applicable and concise verification instructions. `git` repeated the final approach in clean, tracked copies with a local baseline commit, no remote and no index or HEAD changes. Each version alternated which arm ran first within each project. Only these two regression cases were retested.
- Each `calls` entry lists input, cached input and output for one model call. Sums match the CLI's whole-turn events. Costs use 50 credits per million fresh input, 2.5 per million cached input and 250 per million output tokens. Estimates exclude unrelated work, development and offline checks. Actual subscription deductions per job were unavailable.
- The hypothetical comparison gives both first calls the lower of the two observed cached counts and leaves all other counters intact. This sensitivity check is separate from the actual measured counts. Even a favorable result cannot rule out a later adverse cache swing. Retain the release hold until independent, broader samples pass.
