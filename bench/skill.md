# Project skill evaluation

[English setup](../README.md#optional-codex-skill) · [中文安装说明](../README.zh-CN.md#可选的-codex-skill) · [Skill](../skills/compactecho-multiple-json-tickets-only/SKILL.md) · [Recorded counters](results/skill.jsonl)

## What changed

Both sides received the same request in **one new Codex session**. Each task started from an identical project copy. Only the enabled side had the skill in its project-local `.agents/skills` directory. Neither prompt named the skill. No nested Codex session was observed. This measures a different choice from the [two-session CLI benchmark](projects/README.md).

The final revision was read in all six two-ticket runs and neither control. Every final edit on both sides passed the scope check, original tests and independent acceptance checks.

| Revision 4 task | Tokens off | Tokens on | Estimated credits off | Estimated credits on |
|---|---:|---:|---:|---:|
| ms · parse signed input and trim spaces | 135,835 | 99,552 | 0.89040 | 0.83136 |
| CompactEcho · preserve test selectors | 132,319 | 83,866 | 0.89960 | 0.79552 |
| Boltons · indexing and width | 100,552 | 67,607 | 0.84096 | 0.78263 |
| ms · signs and unit spacing | 82,665 | 66,476 | 0.74969 | 0.75256 |
| CompactEcho · file paths and ordinals | 116,843 | 102,381 | 0.88491 | 0.90793 |
| Boltons · sorting and bounded search | 107,720 | 101,791 | 0.97318 | 0.91668 |
| **Six batches** | **675,934** | **521,673** | **5.23874** | **4.98669** |
| Single-ticket control | 97,687 | 145,304 | 0.71849 | 1.05413 |
| Short question control | 14,122 | 14,187 | 0.26934 | 0.27259 |
| **All eight pairs** | **787,743** | **681,164** | **6.22657** | **6.31341** |

- The six batches used 22.82% fewer total tokens. Four of six used fewer estimated credits, down 4.81% in aggregate. The two regressions remain in the table. Across those six pairs, cached input fell by 156,000 tokens while uncached input increased by 1,484 and output increased by 255. There were 34 vs. 25 tool rounds. The [source matcher](projects/README.md#measurement) found zero repeated source bytes on both sides, so the sample establishes no reduction in repeated reads.
- With the controls included, total tokens fell 13.53% and estimated credits **rose 1.39%**. The short question cost an extra 65 input tokens with no tool calls. The single-ticket run with access to the skill took additional steps after an edit failed a check. It never read the skill body. One pair cannot separate session variability from the cost of discovery.
- **Use only in a dedicated project.** The mix of six batches and two controls is illustrative. The sample offers no assurance of savings in other projects, long threads or account balances.

## 中文摘要

两边各用一个新会话，发送同一句请求，只有一边能发现 Skill。六组双工单全部自动读取了技能，普通问答和单工单都没有读取正文。两边的最终代码都通过了修改范围、原有测试和额外验收。

六组双工单合计少用 22.82% 的 Token，估算额度少用 4.81%，其中两组的估算额度反而上升。合并统计单工单和短问答后，Token 总数少了 13.53%，估算额度多了 1.39%。短问答在未调用工具时多出 65 个输入 Token。单工单那次有一次修改出错并返工，无法把整次用量差都归因于 Skill。建议只在专门处理多工单的项目里使用。

## Recheck the data

Run `python3 bench/skill_report.py` locally. The report recalculates totals and checks flags. It makes no model calls. The [ledger](results/skill.jsonl) retains 25 pairs across four revisions, including a pilot that also modified a test file and a third revision that loaded unnecessarily on a single ticket. Each revision has its own tasks and controls. The final revision accounts for 16 of the 50 sessions. Earlier comparisons are diagnostic.

We counted input plus output once per complete Codex turn. Cached input is part of input. Reasoning is part of output. Estimated credits use the [standard GPT-6.2 Sol rates](https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business) of 50, 2.5 and 250 credits per million uncached input, cached input and output tokens. The ledger includes the model's own fixes and retries within each session. It excludes development, offline grading and other assistants.

## Repeat a comparison

1. Use the [pinned projects and dependencies](projects/README.md#reproduce-the-tasks). In addition to the original cases, [bits-list](projects/bits-list.json) uses the same Boltons release and its listutils tests and doctests. Use separate copies of the source archives, without Git metadata. Keep independent checks outside both.
2. Split the two requirements from each JSON into `tickets/1.json` and `tickets/2.json`, retaining the target and identical check in both. Resolve Python to the interpreter with pytest installed. The single-ticket case uses the first ms-parse requirement and [its own acceptance check](projects/ms-single.mjs).
3. Copy the skill into just one checkout. We checked `skills/list` from both project roots. A load required a successful read of the corresponding SKILL.md content in the command trace. This records selection, not compliance. We independently checked edits.
4. Use the same one-message prompt for each side. The Chinese prompt for ms-parse, bits-sequence and ce-fields was “请完成 tickets/1.json 和 tickets/2.json 两份开发工单。只修改指定的目标文件，按要求测试，简短报告。” The other three used “Implement both tickets in tickets/1.json and tickets/2.json. Edit only the specified target file, run the requested tests and report briefly.” The two controls were “只完成 tickets/1.json 这一个开发工单，按要求测试，简短告诉我结果。” and “只回复数字，3 加 5 等于几？”
5. We used Codex CLI 0.180.0-alpha.5.1 with GPT-6.2 Sol, low effort, standard speed, ephemeral workspace-write sessions, user config ignored and hooks, web search, memories and subagents disabled. Other available skills and the host's standing instructions were present on both sides. The two orders were balanced across the six batches. Several pairs ran concurrently.
6. Compare file contents and permissions against each starting copy, excluding the generated Vitest results cache. Check successful execution of the specified command, ignoring surrounding shell whitespace. One listutils invocation had a leading space. Apply only the edited target to a fresh original, then rerun the original suite and matching independent checks. The unchanged sources failed the added checks. The final sample has one run per method per task. Some tasks were reused during development. Caching, errors and run order can influence the differences.
