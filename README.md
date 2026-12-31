# CompactEcho

**English** · [简体中文（含 Token 对照表与使用指南）](README.zh-CN.md) · [Quick start](#quick-start) · [Skill guide](#optional-codex-skill) · [Claude Code demo](https://crz0614.github.io/compactecho/)

CompactEcho includes a command-line tool for batching Codex edits, a local viewer for Claude Code transcripts and an offline test lookup. **The token comparison below covers only `compactecho-work`**, the Node.js command that combines pending edits into one new Codex session. It runs directly from your terminal without installing a Codex Skill or hooks. It leaves existing chats alone.

## Token comparison

Across six pairs of edits, `compactecho-work` used **38.90% fewer tokens than two separate Codex sessions** and **21.47% more than asking for both changes in one message**. If you can write that message yourself, do it.

Each row counts all input and output tokens for both edits, including tool use. The last two columns compare the tool with each alternative. A minus sign means the tool used fewer tokens.

| Edits | Two sessions | One message | Tool | vs. two sessions | vs. one message |
|---|---:|---:|---:|---:|---:|
| CompactEcho · test paths and ordinals | 151,170 | 66,169 | 153,475 | +1.52% | +131.94% |
| CompactEcho · test filters | 161,804 | 81,163 | 82,939 | -48.74% | +2.19% |
| ms · leading plus and whitespace | 163,319 | 66,151 | 80,081 | -50.97% | +21.06% |
| ms · signs and unit spacing | 130,109 | 76,368 | 66,679 | -48.75% | -12.69% |
| Boltons · indexing and bit width | 180,487 | 120,541 | 100,349 | -44.40% | -16.75% |
| Boltons · empty bit conversions | 197,780 | 84,928 | 118,120 | -40.28% | +39.08% |
| **Total** | 984,669 | 495,320 | 601,643 | -38.90% | +21.47% |

For example, accepting a leading `+` and trimming spaces in a duration parser took 163,319 tokens in separate sessions, 80,081 with the tool and 66,151 in one plain request. The tool saved tokens in five of six pairs against separate sessions. Adding test paths and ordinals used 1.52% more.

**Tokens and credits differ.** Cached input is already part of input, and reasoning is part of output. We count each token once. The total percentage uses the summed counts. Weighting cached input, uncached input and output at their respective rates gave **42.42% lower estimated credit usage** than separate sessions and **3.46% higher** than one plain request. These estimates do not measure subscription debits.

We tested six pairs across three projects with GPT-6.2 Sol, once per method per pair. All three methods passed the original tests and independent acceptance checks. We tuned the brief on these same six pairs. Batching also avoids a second startup and a second required test run. Results for single edits and long chats remain unmeasured. [Raw counts](bench/results/work.jsonl) · [Method and limitations](bench/projects/README.md)

## When to use it

Use it when you already have separate tickets for **the same file**, they share **one exact test command**, and you can verify them together. The CLI checks paths and commands for equality. You decide whether the changes are compatible.

### When to skip batching

- You have one change or can already ask for everything together. A single ticket gets a single-edit prompt.
- You need a multi-file refactor or different test commands. Mismatched targets or commands stop the tool before it calls Codex.
- Tickets conflict, require individual sign-off or depend on the outcome of an earlier step. Run them in order and inspect the intermediate results.
- The project or job files come from an untrusted source. Codex can run commands and edit files. Keep secrets out of prompts and attachments.

## Quick start

### Preview locally

Use Git and Node.js 20.19+ on the 20.x line or 22.12+. Run these commands in a shell such as Bash or Zsh. If you already have a checkout, start in its root and skip the first two lines.

```sh
git clone https://github.com/crz0614/compactecho.git
cd compactecho
CE_WORK="$PWD/bin/compactecho-work.mjs"
node "$CE_WORK" bench/projects/example/first.json bench/projects/example/second.json
```

You should see two numbered requirements and one test command. The preview needs no `npm install` or Codex login. It prints the brief without calling a model, running tests or editing files.

### Run on your own project

In the same terminal, move to your target project's root. Put each request in a JSON file like [first.json](bench/projects/example/first.json) and [second.json](bench/projects/example/second.json). Replace the example values with your project's relative source path, task and test command. Keep `target` and `check` identical and give each file a different `tickets` list.

```json
{
  "target": "src/duration.js",
  "tickets": ["Accept one leading plus sign in a duration."],
  "check": "npm test"
}
```

For the second file, the task could be “Ignore spaces around a duration.” Use 1–8 distinct requirements in total. The target must be an existing regular file, with no hidden path segments or symlinks. You can use `-` for one JSON job on stdin.

Preview your own jobs first.

```sh
node "$CE_WORK" first.json second.json
```

**Only run the next command if you want Codex to edit the project.** Use a clean checkout and a signed-in Codex CLI on your PATH. `--run` sends the reviewed brief to one `codex exec --json -` session using your settings and allowance.

```sh
node "$CE_WORK" --run first.json second.json
```

Review the diff and verify both changes. The CLI looks for a completed turn and a successful exact check. A different command spelling, a reported later file change or changed target metadata can invalidate verification. Failed checks leave edits in place. The target path guides the agent. The tool cannot prevent edits elsewhere.

Optional `--attach` includes the entire source in the preview or prompt. It accepts UTF-8 JS, MJS, TS, TSX and Python files up to 8 KiB and checks for stale contents before handoff. Leave it off for sensitive files. Codex can still read project files during a run.

## Optional Codex skill

[CompactEcho for multiple JSON tickets](skills/compactecho-multiple-json-tickets-only/SKILL.md) lets Codex decide whether to combine **two or more named JSON work orders** in the current session. It reuses the work already in context. There is no extra `codex exec` call. The CLI percentages above measure a different workflow.

**Measured scope.** In six two-ticket comparisons, the skill used 22.82% fewer tokens and 4.81% fewer estimated credits in total. Adding a single-ticket control and a short question changed the result to 13.53% fewer tokens and 1.39% more estimated credits. We recommend project-only use.

Use a dedicated project for ticket processing. Copy the skill folder from this checkout into that project's `.agents/skills/` directory. The example assumes you start at the CompactEcho repository root. Replace the destination with a trusted project path. Skip installation if the destination already exists.

```sh
project="/path/to/your/project"
skill="compactecho-multiple-json-tickets-only"
test -d "$project" && mkdir -p "$project/.agents/skills" &&
  test ! -e "$project/.agents/skills/$skill" &&
  cp -R "skills/$skill" "$project/.agents/skills/"
```

Start a new Codex session in that project. Give it two [job files](bench/projects/example/) adapted to your own target and check. Ask “Implement both changes in tickets/1.json and tickets/2.json. Edit only the specified file and run the requested tests.” Codex can select the skill without a mention. It should combine only compatible work, preserve separate checks and wait at review gates. Review the diff yourself.

Keep ordinary requests, one-ticket edits and review-only work on the normal path. [Skill discovery](https://developers.openai.com/codex/skills/) can add context even when the body stays unread. To disable it, move just that skill directory outside the discovery path and open a fresh session. See the [paired skill measurements and limitations](bench/skill.md).

## Claude Code transcript viewer

Inspect which file reads come back after Claude Code compacts its context. Follow a timeline arc to compare turns, line ranges, SHA-256 prefixes and exact byte counts.

The built-in example uses synthetic data. Across two compactions, **52,200 of 65,799 recovery bytes repeated (79.3%)**. The agent read `src/auth/session.ts` on Call +1 both times. A change to `src/api/routes.ts` kept that read out of the echo total. This measures repeated bytes in a demo, independently of the Codex benchmark.

## Offline test lookup

Open `dist-cli/lookup.html` from a local build or the **CompactEcho-lookup** artifact on a successful CI run. The file works independently. Drop a complete, all-passing pytest or Vitest verbose report (plain UTF-8, no color, up to 2 MiB). Search a literal, case-sensitive part of a name or parameter, or type `#50` for the 50th printed result. Click a result to reveal the original line. For conventional pytest IDs, the function and parameter appear as separate selectable fields. The built-in sample is synthetic. File contents stay in the current tab. Nothing is uploaded and no model or test runner is invoked.

## Choose the smallest useful action

For an exact pytest name or parameter, ask the local parser directly. It prints the answer in report order, even for duplicate names. These commands use Node.js without an agent, account or API key.

```sh
node plugins/compact-tests/run.mjs --field function --at 1 --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --field parameter --find 'sku-049-' --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --field function --find 'test_order_049_' -- pytest -v --color=no
```

For an existing **verbose pytest count task**, use this command inside the test script that the agent already calls. There is no additional prompt or global hook to install.

```sh
node plugins/compact-tests/run.mjs --totals -- pytest -v --color=no
```

Only large, clean numeric ranges qualify. In six synthetic count-only pairs, the full Codex CLI estimate fell 55.4% in aggregate. **This test formatter did not consistently reduce usage during edits.** Keep your usual test command for that workflow. If quiet output already works, keep using it. The [measurements](bench/README.md) include control drift, unsuccessful trials and scope limits.

**Migration from 0.3** — an unmarked standalone invocation now passes output through. Use `--compact` to request the broader formatter for pytest or Vitest. See [Compact Tests](plugins/compact-tests/README.md) for all modes, backups and exit codes.

## Run the Claude Code viewer locally

Use Node 20.19+ on the Node 20 line, or Node 22.12+.

```sh
npm ci
npm test
npm run build
node dist-cli/compactecho.js --demo
npm run dev
```

Open the URL printed by Vite. The browser starts with the example loaded. Drop one or more JSONL files, then choose a session for its timeline. The summary covers all loaded sessions. Switch on **Share-Safe Redact** before exporting to alias paths. The arrow beside the demo status downloads the fixture.

## Claude Code transcript CLI

The executable bundle uses Node built-ins only. After building, use `npm link` to make the command available locally, or substitute `node dist-cli/compactecho.js` below.

```sh
compactecho --demo --json
compactecho --file first.jsonl --file second.jsonl --redact
compactecho first.jsonl second.jsonl --html report.html
compactecho --project "$PWD" --days 7
compactecho --days 30 --json > analysis.json
compactecho --help
```

With no inputs, the CLI looks in `~/.claude/projects/*/*.jsonl` for files modified in the past 30 days. Project filtering compares the resolved path with non-alphanumeric characters replaced by hyphens to the project directory name. For a custom storage layout, pass files directly. Explicit files bypass the age filter. HTML reports are self-contained and require an unused output filename.

## Transcript counting rules

1. Each input file is an independent session in transcript order. System compact boundaries, compact metadata and fallback summary markers split intervals. Multiple tools in one assistant message count as one call. Text-only turns do not count.
2. Pair successful Read results by tool ID. Prefer structured file text. Otherwise use the returned string or newline-joined text blocks, which can include tool formatting. Convert backslashes to slashes and remove leading `./`. No filesystem lookup, symlink resolution or case folding occurs.
3. Measure returned text with UTF-8 TextEncoder. Compare each read with earlier intervals of the same session and path. Equal SHA-256 and inclusive line coordinates give an exact echo. The newest exact match wins. Otherwise use the largest matching overlap, comparing common lines with CRLF normalized and a final newline ignored. When line endings differ, count only normalized matching bytes. Never add multiple candidates for one read.
4. Disjoint ranges are fresh. A conflicting range without a matching candidate is a **legitimate changed re-read** and contributes zero echo bytes. Different output can also reflect truncation or formatting. The classification cannot prove an edit occurred.
5. Recovery spans calls +1 through +5 after each boundary, ending at the next boundary if earlier. Divide the summed echo bytes by all successful file-read bytes in those windows, including changed and fresh reads. Empty windows contribute no bytes. A zero denominator displays 0%. Rankings and total echo bytes cover all calls across boundaries.
6. KB means 1,000 bytes. Token estimates use the **~chars/4 heuristic**, implemented as rounded UTF-8 bytes divided by four. This proxy can skew heavily for non-ASCII text.

Repeated text may be essential to resume work. The transcript viewer cannot measure cache hits, billed tokens, avoidable work or dollar savings.

## Transcript privacy and limitations

The viewer and the `compactecho` transcript CLI process local files without inference calls, uploads, telemetry or external assets. The browser keeps selected files in memory. The separate `compactecho-work --run` command invokes Codex and consumes usage. Large transcripts can take time and memory to parse.

Exports omit tool inputs and file bodies. JSON includes metadata and content digests. Share cards shorten common home and repository prefixes by default. Share-Safe mode also aliases file and directory names, retaining depth and extensions. Deterministic aliases and digests can be correlated. Review reports before publication.

The parser flags malformed lines, unsupported records, failed tools and missing results. Inspect warnings before drawing conclusions. Search output and arbitrary shell commands are not treated as file contents.

## Development

The CLI and React workbench use the same synchronous TypeScript modules in `src/core/`. CI tests Node 20. The Pages workflow publishes only `dist/` on pushes to main or manual dispatch. Select GitHub Actions as the repository's Pages source.

[MIT](LICENSE) © 2026 Vesper Chen
