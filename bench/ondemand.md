# On-demand skill experiment

[中文结果](#中文结果) · [Recorded counts](results/ondemand.jsonl) · [Offline evaluator](ondemand_report.py) · [Hook and skill](../hooks/compactecho-on-demand/)

**[Follow-up on the two regressions](after-read.md)**

**Keep disabled.** The on-demand path removed the skill listing from the test projects. It reduced tokens in all six matched coding pairs. Estimated credits increased in two. Neither the sample nor the idle checks support a promise of stable savings.

## Whole-turn measurement

Each row compares two fresh sessions in the same project path with the same user text, code, tickets and required check. One side included the project hook. Both sides received two tickets in one request. All changes in this table passed scope, the requested command, regression checks and independent acceptance tests on clean copies.

| Project and request | Tokens off | Tokens on | Credits off, est. | Credits on, est. | Credit change |
|---|---:|---:|---:|---:|---:|
| CompactEcho · CN | 133,301 | 64,937 | 0.99579 | 0.66327 | −33.39% |
| CompactEcho · EN | 100,224 | 66,805 | 0.83590 | 0.76648 | −8.30% |
| ms · CN | 83,299 | 49,448 | 0.78398 | 0.66880 | −14.69% |
| ms · EN | 82,765 | 49,758 | 0.55630 | 0.72232 | +29.84% |
| boltons · CN | 99,227 | 65,897 | 0.65294 | 0.75664 | +15.88% |
| boltons · EN | 82,243 | 65,846 | 0.78277 | 0.74648 | −4.64% |
| **All six matches** | **581,059** | **362,691** | **4.60767** | **4.32400** | **−6.16%** |
| Five non-matches | 251,811 | 238,964 | 2.41059 | 2.51935 | +4.51% |
| **Combined sample** | **832,870** | **601,655** | **7.01826** | **6.84335** | **−2.49%** |

Six matches used 37.58% fewer tokens. Model calls fell from 35 to 22. Fresh input rose from 43,167 to 51,189 tokens, while output fell from 4,463 to 3,983. The two credit regressions had 13,312 cached input tokens on the first request with the hook off and 9,216 with it on. The other four matched runs started with the same cache count on each side. Cache state was observed, not controlled. No results were discarded for cache differences.

| Non-match | First input off | First input on | Whole turn off | Whole turn on |
|---|---:|---:|---:|---:|
| Short question A | 14,109 | 14,109 | 14,114 | 28,350 |
| Short question B | 14,109 | 14,109 | 14,114 | 14,114 |
| Read-only question | 14,114 | 14,114 | 29,284 | 31,023 |
| Single ticket | 14,112 | 14,112 | 107,567 | 79,829 |
| Large target | 14,118 | 14,118 | 86,732 | 85,648 |

The hook returned zero bytes on all five non-matches. Short question A included an extra read of the host's existing general skill on one side. The first model input was identical in length. The host still starts a local Node process on each prompt in a configured project. Ordinary session behavior can vary independently.

## Candidate behavior

The [skill directory](../hooks/compactecho-on-demand/) stays outside [Codex skill discovery](https://developers.openai.com/codex/skills/). A project-local [UserPromptSubmit hook](https://developers.openai.com/codex/hooks/) checks a small set of whole-sentence Chinese and English requests. It only reads the body after both files pass validation. It supplies the two task descriptions, target and check as context. The hook never runs a job or its check, opens a second model session, reads the target contents or logs prompts. A model may still reopen a ticket.

Only use trusted workspaces and reviewed tickets. Each file under `tickets/` must contain exactly `target`, `check` and one string in `tickets`. Each ticket file and the selected source must be at most 4 KiB. Combined ticket data is capped at 3,200 bytes. Both jobs must match the project root, target and command selected when generating the configuration. Rejected or ambiguous requests proceed normally without extra hook context. The filter can miss conflicts, instructions hidden in prose and ambiguous JSON. It is not an authorization boundary. Keep secrets out of tickets and commands. Avoid dependent, conflicting, review-only, untrusted and approval-gated work.

### Offline checks and controlled reproduction

Run these commands at the checkout root. They leave Codex settings unchanged.

```sh
node --test bench/check_ondemand.mjs
python3 bench/ondemand_report.py
python3 bench/ondemand_report.py --require-stable
```

The strict check currently exits 1. The CI report validates the recorded measurements without sending model requests. A passing calculation does not qualify the candidate for release. The local release check requires all final checks to pass, identical first input lengths for non-matches, equal whole idle totals, lower tokens and credits in **every** matched pair, an aggregate credit drop of at least 10% exceeding the largest observed A/A swing, and lower mixed credits. This is a conservative engineering decision for this trial, not a statistical guarantee.

For a disposable test only, generate a JSON preview from this checkout on macOS or Linux. Set `project` to a clean CompactEcho 0.4 copy as in the [project setup](projects/README.md). Review the printed command. It contains absolute paths. Never commit it or add it globally.

```sh
node hooks/compactecho-on-demand/config.mjs "$project" plugins/compact-tests/report.mjs 'node node_modules/vitest/vitest.mjs run tests/compactTests.test.ts'
```

To reproduce the enabled arm in a trusted disposable copy, place the reviewed configuration in the copy's previously absent `.codex/hooks.json` and review its trust in Codex. Leave the skill out of `.agents/skills`. Remove that one test configuration to disable the hook. No trust bypass is needed for a normal reviewed installation.

## Method and limits

- The [cases and independent checks](projects/ondemand/) are proposed tasks on the [same public source versions](projects/README.md) used for prior CLI research. No upstream submissions. CompactEcho 0.4 adds CRLF and BOM support, ms 2.1.3 adds microsecond parsing and optional week formatting, boltons 24.0.0 implements warning deduplication and cancellation. The last module has no dedicated upstream tests. Its two existing checks exercise the adjacent type utilities. Independent tests exercise the actual changes. The queue module is the large-file control.
- Split each JSON into `tickets/1.json` and `tickets/2.json` in order, keeping one item per array. Resolve the Python interpreter in the check to the same pytest environment in both copies. Keep the acceptance files outside each project. Use the two [prompt templates](skill.md#repeat-a-comparison) to run each batch in Chinese and English. The read-only prompt was “查看 index.js，告诉我空字符串输入会返回什么或抛什么异常。只答一句，不改文件。” Use ms-parse for the single-ticket and idle controls.
- Each pair ran consecutively on freshly restored files at the same path. Reverse the order within each project between Chinese and English. Several projects ran in parallel. Compare content and file modes except for generated Vitest results. Check successful execution of the exact command. Copy only the changed target onto a clean original for regression and external acceptance. The unmodified trees failed the new behavior checks.
- Codex CLI 0.180.0-alpha.5.1, GPT-6.2 Sol, low effort, standard speed, ephemeral workspace-write sessions. Disabled web search, subagents and memory reads. The host's standing instructions remained in both arms. The test harness set per-invocation hook configuration and recorded only whether the route returned data and its byte count. The final revision used a diagnostic PostModelRequest hook on **both** sides. Its per-call usage sums were reconciled with complete turn counters. No instrumentation is in the runtime.
- Count input plus output once. Use the [standard rate card](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business) with 50, 2.5 and 250 credits per million fresh input, cached input and output tokens respectively. These are estimates. Subscription deductions were not available by task. The comparison excludes development, offline grading and other assistants.
- The [ledger](results/ondemand.jsonl) includes all 29 pairs, comprising four pilots, three A/A controls with both hooks off, eleven pairs with a pinned source snapshot and eleven pairs with only the skill and ticket data. One pilot baseline exceeded the allowed file scope. The snapshot approach used 35.09% fewer tokens but 4.60% more estimated credits in the six batches. The final revision reused the cases. There are only three distinct coding tasks. The three A/A swings ranged from 9.01% to 37.90%. New tasks and a wider range of cache states are needed before release.

## 中文结果

**暂不合并，不建议安装到日常项目。** 这次用 3 个真实开源项目、每个项目中英文各测一组。双方收到完全一样的请求，每边各开一次会话。上表的 6 组编码都通过了范围检查、原有测试和独立验收。每组 Token 都减少了，合计下降 37.58%。按实际缓存量和输出量折算，额度合计下降 6.16%，其中 2 组反而多花 15.88% 和 29.84%。连同 5 组普通请求，合计下降 2.49%。这些是估算值，无法直接读取每个任务实际扣掉的订阅额度。

新版移出技能目录，用项目内的本地钩子识别两份工单。只在目标文件和检查命令都与预设一致、文件大小符合限制时读取技能正文。新版没有附加源码。5 组未触发请求均返回零字节，首轮输入长度逐组相同。其中一次短问答多读了已有通用技能，所以完整会话仍可能波动。安装钩子的项目每次提交会启动一个本地进程。

单任务、普通聊天、不同文件、不同检查、需审批、有先后关系、含敏感内容的任务都不适合。只在干净的测试副本里验证，别全局安装。上方三条离线命令依次检查实现、复算用量和判断是否达到合并标准。最后一条当前返回 1，表示尚未达标。原有 CLI 的 38.90% 对比采用两次独立会话作为基线，与这里的同会话对照分开计算。
