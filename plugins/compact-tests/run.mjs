#!/usr/bin/env node
// An opt-in process wrapper for agents that read test output from a terminal.
import { maxBytes as limit } from './report.mjs'
import { answer } from './answer.mjs'
import { spawn } from 'node:child_process'
import { readFileSync, mkdtempSync, readdirSync, lstatSync, unlinkSync, rmdirSync } from 'node:fs'
import { constants, tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { fold, needsDetails, saveLog } from './compact-tests.mjs'

const prefix = 'compactecho-run-'
const ttl = 24 * 60 * 60 * 1000

// Only remove expired logs from our own private directories. Never follow symlinks.
function cleanup() {
  if (!process.getuid) return
  let dirs
  try { dirs = readdirSync(tmpdir()) } catch { return }
  for (const name of dirs) {
    if (!/^compactecho-run-[a-zA-Z0-9]{6}$/.test(name)) continue
    try {
      const dir = join(tmpdir(), name), log = join(dir, 'stdout.log')
      const d = lstatSync(dir)
      if (!d.isDirectory() || d.uid !== process.getuid() || (d.mode & 0o077)) continue
      const s = lstatSync(log)
      if (!s.isFile() || s.uid !== process.getuid() || Date.now() - s.mtimeMs < ttl) continue
      unlinkSync(log)
      rmdirSync(dir)
    } catch { /* Recovery files are optional. */ }
  }
}

function compact(raw) {
  if (!process.getuid || !raw.length) return raw
  const minimum = totals ? 30 * 1024 : 2048
  if (!field && raw.length <= minimum) return raw
  const log = raw.toString('utf8')
  if (!Buffer.from(log).equals(raw)) return raw
  let dir
  try {
    dir = mkdtempSync(join(tmpdir(), prefix))
    const file = join(dir, 'stdout.log')
    if (field) {
      const value = answer(log, query, field)
      if (value) {
        saveLog(file, raw)
        console.error('[CompactEcho] Full test output: ' + file)
        return value
      }
    }
    // The whole-session benchmark covers large consecutive pytest ranges.
    // Explicit lookups and --compact keep the general-purpose formatter.
    const text = field ? undefined : fold(log, file, query, totals)
    const bytes = text ? Buffer.byteLength(text) + 1 : raw.length
    if (text && raw.length - bytes >= minimum && (query || 3 * bytes <= raw.length)) {
      saveLog(file, raw)
      return text + '\n'
    }
  } catch { /* Preserve the original output if a backup is not possible. */ }
  if (dir) { try { rmdirSync(dir) } catch {} }
  return raw
}

const args = process.argv.slice(2)
const totals = args[0] === '--totals'
const format = totals || args[0] === '--compact'
if (format) args.shift()
let field, query
if (args[0] === '--field') {
  field = args[1]
  if (!['function', 'parameter', 'id'].includes(field) ||
      !['--at', '--find'].includes(args[2]) || format) {
    console.error('Expected --field function|parameter|id followed by --at N or --find TEXT.')
    process.exit(2)
  }
  args.splice(0, 2)
}
if (args[0] === '--at' || args[0] === '--find') {
  const [option, value, separator] = args.splice(0, 3)
  if (format || !['--', '--log'].includes(separator) || !value?.trim() || /[\r\n]/.test(value) ||
      (option === '--at' && !/^[1-9]\d{0,8}$/.test(value))) {
    console.error('Expected --at POSITIVE_INTEGER or --find LITERAL, then -- TEST_COMMAND or --log FILE.')
    process.exit(2)
  }
  query = option === '--at' ? { at: Number(value) } : { find: value }
  if (separator === '--log') {
    // Read only. No subprocess, cleanup or new backup for a saved report.
    try {
      if (args.length !== 1) throw new Error('Expected exactly one saved report.')
      const file = args[0]
      const stat = lstatSync(file)
      if (!stat.isFile() || stat.size > limit) throw new Error('Expected a regular log of at most 2 MiB.')
      const log = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))
      const rows = field ? answer(log, query, field) : fold(log, file, { ...query, saved: true })
      if (rows === undefined) throw new Error('Unsupported report or missing field. Inspect the original file.')
      if (!rows) {
        console.error('No matching passing test in this report.')
        process.exitCode = 1
      } else if (field) process.stdout.write(rows)
      else console.log(rows)
    } catch (error) {
      console.error(error.message)
      process.exitCode = 2
    }
    // Flush stdout even when the match list exceeds a pipe buffer.
    await new Promise(resolve => process.stdout.write('', resolve))
    process.exit(process.exitCode ?? 0)
  }
} else if (args[0] === '--') args.shift()
if (!args.length || ['--help', '-h'].includes(args[0])) {
  console.log(`Usage: compactecho-test [--totals | --compact] -- TEST_COMMAND
  compactecho-test [--field function|parameter|id] (--find TEXT | --at N) (-- TEST_COMMAND | --log FILE)
  compactecho-test --field parameter --find sku-049- --log /path/to/stdout.log
  compactecho-test --totals -- pytest -v --color=no
  compactecho-test --find cart -- pytest -v --color=no
  compactecho-test --find cart --log /path/to/stdout.log
  compactecho-test --at 1 -- npm test -- --reporter=verbose --color=false

Without a mode stdout passes through. --totals folds large consecutive pytest
ranges for count-only tasks. --compact also tries smaller reports
and Vitest. --field extracts exact values locally from clean pytest reports.
--find shows all literal matches in passing test IDs. --at uses 1-based
report order. With -- the entire suite runs. Failed or unmatched runs pass through.
With --log only the supplied file is read. A miss exits 1 and an invalid log exits 2.
COMPACTECHO_FULL=1 disables folding. Only run trusted local test commands.`)
  process.exit(args.length ? 0 : 2)
}
const runner = basename(args[0])
const recognized = /^(pytest|vitest)$/.test(runner) ||
  (/^python[23]?(?:\.\d+)?$/.test(runner) && args[1] === '-m' && args[2] === 'pytest') ||
  (/^(npm|pnpm|yarn|bun|npx)$/.test(runner) && /^(?:(?:exec|run) )?(?:test|vitest)(?: |$)/.test(args.slice(1,4).join(' ')))
if (!recognized) {
  console.error('Expected a direct pytest or Vitest test command. Run compactecho-test --help.')
  process.exit(2)
}
cleanup()
const child = spawn(args[0], args.slice(1), { shell: false, stdio: ['inherit','pipe','pipe'] })
// An unmarked run is a pass-through, including inside existing project scripts.
let parts = [], size = 0, bypass = (!format && !query) || process.env.COMPACTECHO_FULL === '1' || needsDetails(args)
function pass() {
  if (bypass) return
  bypass = true
  for (const chunk of parts) process.stdout.write(chunk)
  parts = []
}
child.stdout.on('data', chunk => {
  size += chunk.length
  if (size > limit) pass()
  if (bypass) {
    if (!process.stdout.write(chunk)) {
      child.stdout.pause()
      process.stdout.once('drain', () => child.stdout.resume())
    }
  } else parts.push(chunk)
})
child.stderr.once('data', pass)
child.stderr.pipe(process.stderr, { end: false })
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { pass(); child.kill(s) })
child.on('error', error => {
  pass()
  console.error(error.message)
  process.exitCode = error.code === 'ENOENT' ? 127 : 126
})
child.on('close', (code, signal) => {
  if (code !== 0 || signal) pass()
  if (!bypass) process.stdout.write(compact(Buffer.concat(parts)))
  if (!process.exitCode) process.exitCode = signal ? 128 + (constants.signals[signal] || 0) : code ?? 1
})
