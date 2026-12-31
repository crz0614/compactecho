import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { parseArgs } from 'node:util'
import { parseSession } from '../src/core/parser'
import { demoSession } from '../src/core/demoData'
import { analyzeSessions } from '../src/core/analyzer'
import { htmlReport } from '../src/core/htmlReport'
import type { AggregateAnalysis } from '../src/core/types'
function report(a: AggregateAnalysis) {
  const worst = a.sessions
    .flatMap((s, i) =>
      s.intervals.slice(1).map((v) => ({ ...v, session: i + 1 })),
    )
    .sort((a, b) => b.recoveryEchoBytes - a.recoveryEchoBytes)[0]
  return [
    'CompactEcho — See what your agent reads twice.',
    a.sessions.length +
      (a.sessions.length === 1 ? ' session' : ' sessions') +
      ' · ' +
      a.compactionCount +
      (a.compactionCount === 1 ? ' compaction' : ' compactions'),
    a.recoveryEchoPct.toFixed(1) +
      '% of file bytes read in the first 5 calls after /compact were identical to pre-compact reads',
    a.recoveryEchoBytes +
      ' / ' +
      a.recoveryTotalReadBytes +
      ' B in recovery · ' +
      a.echoBytes +
      ' B overall · ' +
      a.modifiedCount +
      (a.modifiedCount === 1
        ? ' changed re-read excluded'
        : ' changed re-reads excluded'),
    '\nHottest repeated files',
    ...a.files
      .slice(0, 12)
      .map(
        (f) =>
          '█'
            .repeat(Math.ceil((18 * f.echoBytes) / (a.files[0].echoBytes || 1)))
            .padEnd(19) +
          f.echoBytes.toString().padStart(8) +
          ' B  ×' +
          f.repeatCount +
          '  Call +' +
          f.fastestReturn +
          '  ' +
          f.path.replace(/[\x00-\x1f\x7f-\x9f]/g, '?'),
      ),
    worst
      ? '\nWorst by recovery bytes · session ' +
        worst.session +
        ' /compact #' +
        worst.index +
        ' · ' +
        worst.recoveryEchoBytes +
        ' / ' +
        worst.recoveryTotalReadBytes +
        ' B · ' +
        worst.recoveryEchoPct.toFixed(1) +
        '%'
      : '',
    'Parse warnings: ' + a.warningCount,
    ...a.sessions
      .flatMap((s, i) =>
        s.warnings.map(
          (w) => '  Session ' + (i + 1) + ' line ' + w.line + ' · ' + w.code,
        ),
      )
      .slice(0, 8),
  ].join('\n')
}
function main() {
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      demo: { type: 'boolean' },
      file: { type: 'string', multiple: true },
      project: { type: 'string' },
      days: { type: 'string', default: '30' },
      json: { type: 'boolean' },
      html: { type: 'string' },
      redact: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (v.help)
    return console.log(`compactecho [files.jsonl ...] [options]
  --demo           Analyze the synthetic session
  --file PATH      Read a JSONL file (repeatable)
  --project PATH   Discover sessions for this project (default all)
  --days N         Discovery lookback in days (default 30)
  --json           Print JSON
  --html PATH      Save an offline report
  --redact         Alias file paths
  -h, --help       Show help`)
  const days = Number(v.days)
  if (!Number.isFinite(days) || days < 0) throw Error('Invalid --days')
  const files = [
    ...new Set([...(v.file ?? []), ...positionals].map((p) => resolve(p))),
  ]
  if (!files.length && !v.demo) {
    const root = join(homedir(), '.claude', 'projects')
    const project = v.project && resolve(v.project).replace(/[^a-z0-9]/gi, '-')
    let dirs
    try {
      dirs = readdirSync(root, { withFileTypes: true })
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      dirs = [] as import('node:fs').Dirent[]
    }
    for (const dir of dirs) {
      if (!dir.isDirectory() || (project && project !== dir.name)) continue
      const folder = join(root, dir.name)
      for (const f of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, f.name)
        if (
          f.isFile() &&
          path.endsWith('.jsonl') &&
          statSync(path).mtimeMs >= Date.now() - days * 86400000
        )
          files.push(path)
      }
    }
    files.sort()
  }
  const sessions = files.map((p) => parseSession(readFileSync(p, 'utf8')))
  if (v.demo) sessions.push(demoSession())
  if (!sessions.length && !v.json && !v.html)
    return console.log(
      'No recent Claude Code transcripts found. Try compactecho --demo or compactecho --file <path>.',
    )
  const a = analyzeSessions(sessions, v.redact)
  if (v.html) writeFileSync(v.html, htmlReport(a), { flag: 'wx' })
  console.log(v.json ? JSON.stringify(a, null, 2) : report(a))
}
try {
  main()
} catch (e) {
  console.error(
    'compactecho:',
    process.argv.includes('--redact')
      ? 'Check arguments, input files and output location.'
      : (e as Error).message,
  )
  process.exitCode = 1
}
