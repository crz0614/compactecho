# Compact Tests

This optional formatter shortens verbose passing pytest and Vitest output before a terminal agent reads it. It leaves file reads and edits alone. Choose it for questions about totals and status. For individual parameters, detailed ordering, benchmarks or sensitive logs, use the original command.

## Codex and terminal agents

Use Node.js 20.19+ on macOS or Linux. No npm install is required for the formatter itself. From the CompactEcho checkout you can run

```sh
node plugins/compact-tests/run.mjs -- pytest -v --color=no
node plugins/compact-tests/run.mjs -- npm test -- --reporter=verbose --color=false
```

To use another working directory, pass the absolute path to `run.mjs` or use `compactecho-test` after building and linking the package. The test runner must already be available in the target project. The command launches local code with your privileges. Run trusted tests only. The wrapper never evaluates a shell string.

For ongoing use, add this instruction to one project's agent instructions after linking the command.

> When you need a pass count from a long verbose test run, use `compactecho-test -- pytest -v --color=no`. Use plain pytest when inspecting individual cases. On a missing detail, read the referenced backup once before rerunning.

Only wrapped commands are affected. Set `COMPACTECHO_FULL=1` to bypass folding. The wrapper buffers up to 2 MiB of stdout and may delay progress until the process exits. Stderr, nonzero status, invalid UTF-8 and interrupted runs pass through. The original exit status is preserved. On systems without POSIX owner checks, folding stays off.

## Optional Claude Code hook

Launch a compatible client with `claude --plugin-dir "$PWD/plugins/compact-tests"`. Omit the flag to disable. A trailing ` # full` on a Bash command opts out of the hook. The hook only handles direct foreground Bash tests with simple arguments and a successful response. It relies on the client's [PostToolUse interface](https://code.claude.com/docs/en/hooks#posttooluse-decision-control). The hook has local fixture coverage. Claude subscription savings remain untested.

## What stays visible

- The pass count and final summary, non-test lines, first and last pytest cases, shared parameterized function names where unambiguous, and pytest duration tables.
- Vitest cases taking at least 100 ms and up to three slowest cases above the fastest time.
- Recognized diagnostics, incomplete totals, skipped cases, colored logs and ambiguous reports trigger conservative handling. Custom reporters and localized diagnostics may look different.

At least ten removable pass rows are required. The standalone command also requires at least 2 KiB net reduction. The hook uses a threshold of more than 512 bytes. A shorter log can still cost more when a follow-up read is needed. See the [measurements](../../bench/README.md).

## Private recovery

The printed path points to the original stdout under the OS temporary directory. Files use mode 0600 and directories 0700. The wrapper attempts to remove its own expired logs on subsequent runs after 24 hours. The hook uses a separate directory and cleans it on SessionEnd. A crash can leave files behind. Delete them earlier if sensitive, or avoid wrapping the command. Neither formatter makes network calls. Test code and agent clients have their own network and logging behavior.
