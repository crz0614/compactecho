# CompactEcho — See what your agent reads twice.

[Live demo](https://crz0614.github.io/compactecho/) · [GitHub](https://github.com/crz0614/compactecho)

Inspect which file reads come back after Claude Code compacts its context. Follow a timeline arc to compare turns, line ranges, SHA-256 prefixes and exact byte counts.

The built-in example is entirely synthetic. Across two compactions, **52,200 of 65,799 recovery bytes repeated (79.3%)**. The agent read `src/auth/session.ts` on Call +1 both times. A change to `src/api/routes.ts` kept that read out of the echo total.

## Offline test lookup

Open `dist-cli/lookup.html` from a local build or the **CompactEcho-lookup** artifact on a successful CI run. The file works independently. Drop a complete, all-passing pytest or Vitest verbose report (plain UTF-8, no color, up to 2 MiB). Search a literal, case-sensitive part of a name or parameter, or type `#50` for the 50th printed result. Click a result to reveal the original line. The built-in sample is synthetic. File contents stay in the current tab. Nothing is uploaded and no model or test runner is invoked.

## Reduce repetitive test output

If you already have a verbose test report, search it directly. The command reads one file and prints matching original rows. It requires Node.js and no model subscription.

```sh
node plugins/compact-tests/run.mjs --find 'sku-049-' --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --at 50 --log /path/to/stdout.log
```

Run verbose tests through [Compact Tests](plugins/compact-tests/README.md) when an agent only needs the outcome. It keeps diagnostics and the original summary, then shows where to find the full private log. This optional command works without a global install or changes to your Codex settings.

```sh
node plugins/compact-tests/run.mjs -- pytest -v --color=no
node plugins/compact-tests/run.mjs --at 1 -- pytest -v --color=no
node plugins/compact-tests/run.mjs --find 'sku-049-' -- pytest -v --color=no
node plugins/compact-tests/run.mjs -- npm test -- --reporter=verbose --color=false
```

The [paired Codex measurements](bench/README.md) cover successful tests, follow-up reads, errors and a no-op control. Benefits depended on the task. Use `--at` for a position or `--find` for a literal substring of a test ID. A miss returns the full output. The wrapper runs locally without a model or API key. The earlier 79.3% demo above measures repeated file bytes only.

## Run locally

Use Node 20.19+ on the Node 20 line, or Node 22.12+.

```sh
npm ci
npm test
npm run build
node dist-cli/compactecho.js --demo
npm run dev
```

Open the URL printed by Vite. The browser starts with the example loaded. Drop one or more JSONL files, then choose a session for its timeline. The summary covers all loaded sessions. Switch on **Share-Safe Redact** before exporting to alias paths. The arrow beside the demo status downloads the fixture.

## CLI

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

## Counting rules

1. Each input file is an independent session in transcript order. System compact boundaries, compact metadata and fallback summary markers split intervals. Multiple tools in one assistant message count as one call. Text-only turns do not count.
2. Pair successful Read results by tool ID. Prefer structured file text. Otherwise use the returned string or newline-joined text blocks, which can include tool formatting. Convert backslashes to slashes and remove leading `./`. No filesystem lookup, symlink resolution or case folding occurs.
3. Measure returned text with UTF-8 TextEncoder. Compare each read with earlier intervals of the same session and path. Equal SHA-256 and inclusive line coordinates give an exact echo. The newest exact match wins. Otherwise use the largest matching overlap, comparing common lines with CRLF normalized and a final newline ignored. When line endings differ, count only normalized matching bytes. Never add multiple candidates for one read.
4. Disjoint ranges are fresh. A conflicting range without a matching candidate is a **legitimate changed re-read** and contributes zero echo bytes. Different output can also reflect truncation or formatting. The classification cannot prove an edit occurred.
5. Recovery spans calls +1 through +5 after each boundary, ending at the next boundary if earlier. Divide the summed echo bytes by all successful file-read bytes in those windows, including changed and fresh reads. Empty windows contribute no bytes. A zero denominator displays 0%. Rankings and total echo bytes cover all calls across boundaries.
6. KB means 1,000 bytes. Token estimates use the **~chars/4 heuristic**, implemented as rounded UTF-8 bytes divided by four. This proxy can skew heavily for non-ASCII text.

Repeated text may be essential to resume work. CompactEcho does not measure cache hits, billed tokens, avoidable work or dollar savings.

## Privacy and limitations

No inference calls, upload endpoint, telemetry or external assets. The browser processes selected files in memory. The CLI reads only local files. Neither interface sends the transcript anywhere. Large transcripts can take time and memory to parse.

Exports omit tool inputs and file bodies. JSON includes metadata and content digests. Share cards shorten common home and repository prefixes by default. Share-Safe mode also aliases file and directory names, retaining depth and extensions. Deterministic aliases and digests can be correlated. Review reports before publication.

The parser flags malformed lines, unsupported records, failed tools and missing results. Inspect warnings before drawing conclusions. Search output and arbitrary shell commands are not treated as file contents.

## Development

The CLI and React workbench use the same synchronous TypeScript modules in `src/core/`. CI tests Node 20. The Pages workflow publishes only `dist/` on pushes to main or manual dispatch. Select GitHub Actions as the repository's Pages source.

[MIT](LICENSE) © 2026 Vesper Chen
