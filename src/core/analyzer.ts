import type {
  AggregateAnalysis,
  ParsedSession,
  SessionAnalysis,
  IntervalSummary,
  FileEchoRank,
  EchoMatch,
  ToolReadEvent,
  Totals,
} from './types'
import { anonymizePathForShare } from './redactor'
type Raw = ParsedSession['reads'][number]
const percent = (n: number, d: number) => (d ? (100 * n) / d : 0)

// Compare only the common coordinates. Retain terminators for byte accounting.
function overlap(a: Raw, b: Raw) {
  const start = Math.max(a.startLine, b.startLine),
    end = Math.min(a.endLine, b.endLine)
  if (start > end) return null
  const slice = (r: Raw) =>
    r.content
      .split(/(?<=\n)/)
      .slice(start - r.startLine, end - r.startLine + 1)
      .join('')
  const left = slice(a),
    right = slice(b)
  const normalized = (s: string) =>
    s.replaceAll('\r\n', '\n').replace(/\n$/, '')
  if (normalized(left) !== normalized(right)) return 0
  return new TextEncoder().encode(left === right ? right : normalized(right))
    .length
}
function totals(intervals: IntervalSummary[]): Totals {
  const ranks = new Map<string, FileEchoRank>()
  let echoBytes = 0,
    echoCount = 0,
    modifiedCount = 0,
    recoveryEchoBytes = 0,
    recoveryTotalReadBytes = 0
  for (const interval of intervals) {
    recoveryEchoBytes += interval.recoveryEchoBytes
    recoveryTotalReadBytes += interval.recoveryTotalReadBytes
    for (const m of interval.matches) {
      if (m.kind === 'modified_reread') {
        modifiedCount++
        continue
      }
      echoCount++
      echoBytes += m.echoBytes
      const { path, callOffset } = m.after
      const rank = ranks.get(path) ?? {
        path,
        repeatCount: 0,
        echoBytes: 0,
        estimatedTokens: 0,
        fastestReturn: Infinity,
      }
      rank.repeatCount++
      rank.echoBytes += m.echoBytes
      rank.estimatedTokens = Math.round(rank.echoBytes / 4)
      rank.fastestReturn = Math.min(rank.fastestReturn, callOffset)
      ranks.set(path, rank)
    }
  }
  return {
    echoBytes,
    echoCount,
    modifiedCount,
    recoveryEchoBytes,
    recoveryTotalReadBytes,
    recoveryEchoPct: percent(recoveryEchoBytes, recoveryTotalReadBytes),
    files: [...ranks.values()].sort((a, b) => b.echoBytes - a.echoBytes),
  }
}
export function analyzeSession(
  session: ParsedSession,
  redact = false,
): SessionAnalysis {
  const { turns, boundaries, warnings } = session
  const intervals: IntervalSummary[] = Array.from(
    { length: boundaries.length + 1 },
    (_, index) => ({
      index,
      reads: [],
      matches: [],
      recoveryMatches: [],
      recoveryTotalReadBytes: 0,
      recoveryEchoBytes: 0,
      recoveryEchoPct: 0,
    }),
  )
  const history = new Map<string, { raw: Raw; event: ToolReadEvent }[]>()
  for (const [i, raw] of session.reads.entries()) {
    const { content, ...event } = raw
    if (redact) {
      event.path = anonymizePathForShare(raw.path)
      event.id = 'read-' + i
      event.name = 'Read'
    }
    const interval = intervals[event.interval]
    interval.reads.push(event)
    const window = event.interval > 0 && event.callOffset <= 5
    if (window) interval.recoveryTotalReadBytes += event.bytes
    const prior = history.get(raw.path) ?? []
    let best: EchoMatch | undefined
    for (let j = prior.length - 1; j >= 0; j--) {
      const { raw: a, event: before } = prior[j]
      if (before.interval === event.interval) continue
      if (
        a.digest === raw.digest &&
        a.startLine === raw.startLine &&
        a.endLine === raw.endLine
      ) {
        best = {
          before,
          after: event,
          kind: 'exact_echo',
          echoBytes: event.bytes,
        }
        break
      }
      const bytes = overlap(a, raw)
      if (bytes === null) continue
      if (bytes > (best?.echoBytes ?? 0))
        best = {
          before,
          after: event,
          kind: 'overlapping_echo',
          echoBytes: bytes,
        }
      else if (!best && a.digest !== raw.digest)
        best = { before, after: event, kind: 'modified_reread', echoBytes: 0 }
    }
    if (best) {
      interval.matches.push(best)
      if (window && best.kind !== 'modified_reread') {
        interval.recoveryMatches.push(best)
        interval.recoveryEchoBytes += best.echoBytes
      }
    }
    prior.push({ raw, event })
    history.set(raw.path, prior)
  }
  for (const v of intervals)
    v.recoveryEchoPct = percent(v.recoveryEchoBytes, v.recoveryTotalReadBytes)
  return { turns, boundaries, warnings, intervals, ...totals(intervals) }
}
export function analyzeSessions(
  parsed: ParsedSession[],
  redact = false,
): AggregateAnalysis {
  const sessions = parsed.map((s) => analyzeSession(s, redact))
  return {
    sessions,
    ...totals(sessions.flatMap((s) => s.intervals)),
    compactionCount: sessions.reduce((n, s) => n + s.boundaries.length, 0),
    warningCount: sessions.reduce((n, s) => n + s.warnings.length, 0),
  }
}
