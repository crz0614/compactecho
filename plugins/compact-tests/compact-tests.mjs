import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Only direct invocations. Piping, chaining, comments and unusual flags opt out.
const direct = /^(?:(?:npm|yarn|pnpm|bun) (?:run )?test|(?:npx |pnpm exec |\.\/node_modules\/\.bin\/)?vitest(?: run)?|(?:python3? -m )?pytest)(?: +[-a-zA-Z0-9_./:=]+)*$/
const green = /^ +✓ ([^ >]+) > .+ (\d+(?:\.\d+)?)ms *$/
const passed = /^(\S+\.py)::.+ PASSED +\[ *(\d{1,3})%\] *$/
const diagnostics = /\b(?:warn|\w*warnings?|errors?|stderr|skip(?:ped)?|todo|fail(?:ed|ing|ures?)?|xfail(?:ed)?|xpass(?:ed)?|benchmarks?|deprecated|deprecation|traceback|timeouts?|flaky|retries|retry|reruns?|interrupted|cancell?ed|truncated|deselected|timed out|killed|sigkill|sigterm|exit(?: code)?[ :=]+[1-9]\d*)\b/i
const maxBytes = 2 * 1024 * 1024

export function fold(log, path) {
  if (typeof log !== 'string' || typeof path !== 'string' || !path || /[\r\n]/.test(path) || Buffer.byteLength(log) > maxBytes ||
      /[\x1b\0\r⚠✗✘×❌]|警告|跳过|失败/.test(log)) return
  const lines = log.split('\n')
  if (lines.some(s => s.length > 4096)) return
  const summaries = [...log.matchAll(/^ +Tests +([1-9]\d*) passed \(\1\) *$|^=+ +([1-9]\d*) passed in \d+(?:\.\d+)?s(?: \(\d+:\d\d:\d\d\))? +=+ *$/gm)]
  if (summaries.length !== 1) return
  const [summary] = summaries
  const total = Number(summary[1] || summary[2])
  const vitest = !!summary[1]
  const rows = []
  let files, finished = false
  for (const [i, line] of lines.entries()) {
    if (line === summary[0]) { finished = true; continue }
    if (/^ +Test Files +/.test(line)) {
      const match = /^ +Test Files +([1-9]\d*) passed \(\1\) *$/.exec(line)
      if (!vitest || !match || files || finished) return
      files = Number(match[1])
      continue
    }
    const collected = /^(?:collecting \.\.\. )?collected (\d+) items?\b/.exec(line)
    if (!vitest && collected && Number(collected[1]) !== total) return
    const row = (vitest ? green : passed).exec(line)
    if (!row) {
      if (diagnostics.test(line) || /^ *(?:✓|Tests +\d)| PASSED +\[|^=+ +\d+ passed\b/.test(line)) return
      continue
    }
    if (finished || files) return
    if (!vitest && Number(row[2]) !== Math.floor(100 * (rows.length + 1) / total)) return
    rows.push({ i, file: row[1], ms: vitest ? Number(row[2]) : 0 })
  }
  if (rows.length !== total || total < 10) return
  if (files && files !== new Set(rows.map(r => r.file)).size) return

  // Keep the slowest three and every 100ms+ case in place. pytest -v
  // has no per-row timing; its separate --durations table stays intact.
  // A passing title can itself mention a diagnostic (e.g. "handles
  // failure events"). Leave those lines visible as well.
  const foldable = new Map(rows.filter(r => !diagnostics.test(lines[r.i])).map(r => [r.i, r.file]))
  if (vitest) {
    rows.sort((a, b) => b.ms - a.ms)
    const fastest = rows.at(-1).ms
    rows.forEach(({ i, ms }, rank) => {
      if (ms >= 100 || (rank < 3 && ms > fastest)) foldable.delete(i)
    })
  }
  if (!vitest) {
    // Keep the real first and last nodes so their names, parameters and
    // progress are unambiguous, even when the middle spans many functions.
    foldable.delete(rows[0].i)
    foldable.delete(rows.at(-1).i)
  }
  if (foldable.size < 10) return
  const result = []
  for (let i = 0; i < lines.length;) {
    const file = foldable.get(i)
    if (!file) { result.push(lines[i++]); continue }
    const start = i
    while (foldable.get(i) === file) i++
    // Parameter lists can be huge. Preserve a shared test identity only if
    // every folded node has that exact name. Omit parameters from the label.
    let label = ''
    if (!vitest) {
      const prefix = file + '::'
      const name = lines[start].slice(prefix.length).match(/^([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)\[/)?.[1]
      if (name && name.length <= 160 &&
          lines.slice(start, i).every(line => line.startsWith(prefix + name + '['))) {
        label = ' ::' + name
      }
    }
    result.push('  PASS ' + file + ' (' + (i - start) + ')' + label)
  }
  const text = result.join('\n') + '\n[CompactEcho] ' + foldable.size + ' pass rows folded. Full test output: ' + path
  return Buffer.byteLength(text) + 512 < Buffer.byteLength(log) ? text : undefined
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
      !direct.test(input.command) || input.run_in_background || process.env.COMPACTECHO_FULL === '1' ||
      typeof r?.stdout !== 'string' || r.stderr !== '' || r.interrupted !== false ||
      r.isImage || r.isError || r.error || r.signal || r.cancelled || r.canceled || r.timedOut || r.backgroundTaskId ||
      [r.exitCode, r.exit_code, r.returncode].some(code => code !== undefined && code !== 0) ||
      r.persistedOutputPath || r.truncated || r.returnCodeInterpretation) return
  const path = join(dir, randomUUID() + '.log')
  const stdout = fold(r.stdout, path)
  if (!stdout) return
  try { mkdirSync(dir, { mode: 0o700 }) } catch (e) { if (e.code !== 'EEXIST') throw e }
  if (!privateDir(dir)) return
  writeFileSync(path, r.stdout, { mode: 0o600, flag: 'wx' })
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
