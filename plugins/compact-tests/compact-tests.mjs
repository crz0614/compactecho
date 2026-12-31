import { diagnostics, maxBytes, parseReport } from './report.mjs'
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, lstatSync, mkdirSync, openSync, readdirSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Only direct invocations. Piping, chaining, comments and unusual flags opt out.
const direct = /^(?:(?:npm|yarn|pnpm|bun) (?:run )?test|(?:npx |pnpm exec |\.\/node_modules\/\.bin\/)?vitest(?: run)?|(?:python3? -m )?pytest)(?: +[-a-zA-Z0-9_./:=]+)*$/
// A selector already asks the runner for details. Do not buffer its output.
// The -m in "python -m pytest" launches pytest rather than filtering it.
export function needsDetails(argv) {
  const start = argv[1] === '-m' && argv[2] === 'pytest' ? 3 : 1
  return argv.slice(start).some(arg =>
    arg.includes('::') || /^-[kmtw]/.test(arg) ||
    /^--(?:testNamePattern|test-name-pattern|collect-only|co|watch|watchAll|list|lf|last-failed|failed|durations|durations-min|benchmark-only)(?:=|$)/.test(arg))
}

// Show a range only if every ID is the next canonical decimal integer.
// Anything else (gaps, leading zeroes, nested brackets) stays literal.
function numericRun(nodes) {
  const match = /^([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)\[(0|[1-9]\d{0,8})\]$/.exec(nodes[0])
  if (!match || nodes.length < 4) return
  const first = Number(match[2])
  if (nodes.every((node, j) => node === match[1] + '[' + (first + j) + ']')) {
    return ' ::' + nodes[0] + ' to ::' + nodes.at(-1) + ' (inclusive, step 1)'
  }
}

export function fold(log, path, query, rangesOnly = false) {
  if (typeof path !== 'string' || !path || /[\r\n]/.test(path)) return
  const report = parseReport(log)
  if (!report || (!query?.saved && report.rows.length < 10)) return
  const { lines, rows, summary, vitest } = report

  if (rangesOnly && vitest) return

  // Keep the slowest three and every 100ms+ case in place. pytest -v
  // has no per-row timing; its separate --durations table stays intact.
  // A passing title can itself mention a diagnostic (e.g. "handles
  // failure events"). Leave those lines visible as well.
  const foldable = new Map(rows.filter(r => !diagnostics.test(lines[r.i])).map(r => [r.i, r.file]))
  if (vitest) {
    const byTime = [...rows].sort((a, b) => b.ms - a.ms)
    const fastest = byTime.at(-1).ms
    byTime.forEach(({ i, ms }, rank) => {
      if (ms >= 100 || (rank < 3 && ms > fastest)) foldable.delete(i)
    })
  }
  if (!vitest && !query) {
    // Keep the real first and last nodes so their names, parameters and
    // progress are unambiguous, even when the middle spans many functions.
    foldable.delete(rows[0].i)
    foldable.delete(rows.at(-1).i)
  }
  if (!query?.saved && foldable.size < 10) return
  // Filter only verified passing rows, never the command being executed.
  // A missing selection, an ambiguous report or a small gain leaves stdout intact.
  if (query) {
    const matches = rows.filter(({ id }, index) =>
      query.at ? index + 1 === query.at : id.includes(query.find))
    if (query.saved) {
      if (!matches.length) return ''
      return matches.map(({ i }) => lines[i]).join('\n') + '\n' + summary
    }
    if (!matches.length) return
    for (const { i } of matches) foldable.delete(i)
    if (foldable.size < 10) return
    const body = lines.filter((_, i) => !foldable.has(i)).join('\n')
    const label = query.at ? 'Pass #' + query.at : matches.length + ' matching passes'
    return body + '\n[CompactEcho] ' + label + ' shown verbatim. ' + foldable.size +
      ' other passes omitted. Full test output: ' + path
  }
  const result = []
  for (let i = 0; i < lines.length;) {
    const file = foldable.get(i)
    if (!file) { result.push(lines[i++]); continue }
    const start = i
    // Keep adjacent functions separate, even in the same file. Do not sort,
    // deduplicate or move an irregular ID into another group.
    const family = rangesOnly ? lines[i].split('[', 1)[0] + '[' : null
    do { i++ } while (foldable.get(i) === file && (!family || lines[i].startsWith(family)))
    // Strip only the repeated file prefix and validated pytest progress.
    // Keep the full suite path, duplicate titles and Vitest timings in log order.
    const group = lines.slice(start, i)
    const nodes = group.map(line => vitest
      ? line.slice(line.indexOf(' > ') + 3)
      : line.slice(file.length + 2, line.lastIndexOf(' PASSED ')))
    const range = vitest ? undefined : numericRun(nodes)
    if (rangesOnly && !range) return
    const header = '  PASS ' + file + ' (' + nodes.length + ')'
    const block = range ? header + range : header + '\n  ' + nodes.join('\n  ')
    if (Buffer.byteLength(block) < Buffer.byteLength(group.join('\n'))) result.push(block)
    else {
      for (let j = start; j < i; j++) {
        result.push(lines[j])
        foldable.delete(j)
      }
    }
  }
  if (foldable.size < 10) return
  const text = result.join('\n') + '\n[CompactEcho] ' + foldable.size + ' pass rows folded. Full test output: ' + path
  return Buffer.byteLength(text) + 512 < Buffer.byteLength(log) ? text : undefined
}

// Only remove a partial file that we created with exclusive access.
export function saveLog(path, data) {
  const fd = openSync(path, 'wx', 0o600)
  try {
    try { writeFileSync(fd, data) } finally { closeSync(fd) }
  } catch (error) {
    try { unlinkSync(path) } catch {}
    throw error
  }
}

function sessionDir(id) {
  const key = createHash('sha256').update(id).digest('hex').slice(0, 32)
  return join(tmpdir(), 'compactecho-' + key)
}

function privateDir(dir) {
  const st = lstatSync(dir)
  return st.isDirectory() && st.uid === process.getuid() && (st.mode & 0o077) === 0
}

function handle(event) {
  const { session_id: id, hook_event_name: hook, tool_input: input, tool_response: r } = event
  if (!process.getuid || typeof id !== 'string' || !id) return
  const dir = sessionDir(id)
  if (hook === 'SessionEnd') {
    if (!privateDir(dir)) return
    for (const f of readdirSync(dir)) {
      if (/^[0-9a-f-]{36}\.log$/.test(f)) unlinkSync(join(dir, f))
    }
    rmdirSync(dir)
    return
  }
  if (hook !== 'PostToolUse' || event.tool_name !== 'Bash' ||
      typeof input?.command !== 'string' || input.command.length > 2048 ||
      !direct.test(input.command) || needsDetails(input.command.split(/ +/)) || input.run_in_background || process.env.COMPACTECHO_FULL === '1' ||
      typeof r?.stdout !== 'string' || r.stderr !== '' || r.interrupted !== false ||
      r.isImage || r.isError || r.error || r.signal || r.cancelled || r.canceled || r.timedOut || r.backgroundTaskId ||
      [r.exitCode, r.exit_code, r.returncode].some(code => code !== undefined && code !== 0) ||
      r.persistedOutputPath || r.truncated || r.returnCodeInterpretation) return
  const path = join(dir, randomUUID() + '.log')
  const stdout = fold(r.stdout, path)
  if (!stdout) return
  try { mkdirSync(dir, { mode: 0o700 }) } catch (e) { if (e.code !== 'EEXIST') throw e }
  if (!privateDir(dir)) return
  saveLog(path, r.stdout)
  return { hookSpecificOutput: { hookEventName: hook, updatedToolOutput: { ...r, stdout } } }
}

// Imports only expose the pure formatter. The hook leaves the tool output
// intact on malformed input or if saving a private backup fails.
try {
  if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
    const chunks = []
    let size = 0
    for await (const buf of process.stdin) {
      size += buf.length
      if (size <= maxBytes) chunks.push(buf)
    }
    if (size <= maxBytes) {
      const result = handle(JSON.parse(Buffer.concat(chunks).toString()))
      if (result) process.stdout.write(JSON.stringify(result))
    }
  }
} catch { /* No rewrite. */ }
