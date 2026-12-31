# Compact Tests

This optional formatter shortens verbose passing pytest and Vitest output before a terminal agent reads it. It leaves file reads and edits alone. For a specific name or parameter, use a focused lookup. For benchmarks or sensitive logs, use the original command.

## Search a saved report locally

If a previous run printed a path, use it directly. These commands read only the specified file. No agent, network, test runner or re-execution is needed.

```sh
node plugins/compact-tests/run.mjs --find 'sku-049-' --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --at 50 --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --field parameter --find 'sku-049-' --log /path/to/stdout.log
```

The lookup accepts a complete, clean, uncolored pytest or Vitest verbose report in a regular UTF-8 file up to 2 MiB. It prints the original matching rows and summary. Exit codes are 0 for a match, 1 for a miss and 2 for an invalid request or unsupported log. A saved report reflects an earlier run. It cannot verify subsequent edits.

With `--field function|parameter|id`, the local parser returns only the requested pytest values, one per matching row in printed order. It preserves duplicates, nested brackets and class separators inside parameters. A missing field on any matched row fails the entire saved query. For scripts, use this saved-file form to distinguish a miss from invalid input.

## Codex and terminal agents

Use Node.js 20.19+ on macOS or Linux. No npm install is required for the formatter itself. From the CompactEcho checkout you can run

```sh
node plugins/compact-tests/run.mjs --totals -- pytest -v --color=no
node plugins/compact-tests/run.mjs --compact -- npm test -- --reporter=verbose --color=false
```

Use `--totals` only when the task is counting results from an already verbose pytest suite. It requires at least 30 KiB of net savings and a summary no larger than one third of the original. The threshold is a conservative size guard, not a model cost predictor. Each abbreviated block must have consecutive integer IDs from a single file and function. The first and last test remain verbatim. This mode preserves the full log locally.

Use the ordinary test command for code edits and for quiet, targeted or diagnostic requests. Adding a selector instruction to an agent prompt raised estimated usage in earlier trials. No prompt, hook or account setting is changed by the standalone runner. Since 0.4, bare `-- TEST_COMMAND` passes stdout through. Explicit `--compact` requests the general formatter, including Vitest.

### Look up a test during a fresh run

Choose the query before running the command. It changes only the displayed results. The full suite still executes once.

```sh
node plugins/compact-tests/run.mjs --field function --at 1 -- pytest -v --color=no
node plugins/compact-tests/run.mjs --find 'sku-049-' -- pytest -v --color=no
node plugins/compact-tests/run.mjs --find 'cart > totals' -- npm test -- --reporter=verbose --color=false
```

`--at N` uses the 1-based order printed by the reporter, which can differ from source order. `--find TEXT` selects every passing test ID containing the literal, case-sensitive string, including suite names and file paths. Quote shell arguments. Matched rows stay verbatim. Recognized diagnostics, slow Vitest rows and the original summary remain available. On a miss the full output passes through. If you already ran a wrapped test, use the private log path in its result to check another detail locally.

On a fresh run with `--field`, a successful extraction sends the values to stdout and the full private backup path to stderr. On failure, a miss, an unsupported report or a bypass, the original output and test status pass through. Run this command locally to avoid starting an agent session. Running it inside an agent still incurs that session's costs.

To use another working directory, pass the absolute path to `run.mjs` or use `compactecho-test` after building and linking the package. The test runner must already be available in the target project. The command launches local code with your privileges. Run trusted tests only. The wrapper never evaluates a shell string.

Only wrapped commands are affected. Set `COMPACTECHO_FULL=1` to bypass folding. The wrapper buffers up to 2 MiB of stdout and may delay progress until the process exits. Stderr, nonzero status, invalid UTF-8 and interrupted runs pass through. The original exit status is preserved. On systems without POSIX owner checks, folding stays off.

## Optional Claude Code hook

Launch a compatible client with `claude --plugin-dir "$PWD/plugins/compact-tests"`. Omit the flag to disable. A trailing ` # full` on a Bash command opts out of the hook. The hook only handles direct foreground Bash tests with simple arguments and a successful response. It relies on the client's [PostToolUse interface](https://code.claude.com/docs/en/hooks#posttooluse-decision-control). The hook has local fixture coverage. Claude subscription savings remain untested.

## What stays visible

- The pass count, final summary, non-test lines and pytest duration tables. In automatic mode, first and last pytest cases stay intact. Contiguous integer parameters use a range only when every ID is verified in order. Other IDs are shown literally with a shared file header, or the output passes through.
- Existing runner selectors such as pytest `-k`, `-m`, `::`, Vitest `-t` and supported diagnostic flags bypass the formatter.
- Vitest cases taking at least 100 ms and up to three slowest cases above the fastest time.
- Recognized diagnostics, incomplete totals, skipped cases, colored logs and ambiguous reports trigger conservative handling. Custom reporters and localized diagnostics may look different.

Folding needs at least ten removable pass rows. The general `--compact` mode and live row previews require at least 2 KiB net reduction. The general formatter also requires the smaller form to fit within one third of the original. Exact `--field` requests do not impose a minimum size. The hook uses a threshold of more than 512 bytes. A shorter log can still cost more when a follow-up read is needed. See the [measurements](../../bench/README.md).

## Private recovery

The printed path points to the original stdout under the OS temporary directory. Files use mode 0600 and directories 0700. The wrapper attempts to remove its own expired logs on subsequent runs after 24 hours. The hook uses a separate directory and cleans it on SessionEnd. A crash can leave files behind. Delete them earlier if sensitive, or avoid wrapping the command. Neither formatter makes network calls. Test code and agent clients have their own network and logging behavior.
