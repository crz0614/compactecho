export interface ParseWarning {
  line: number
  code: 'malformed' | 'unknown' | 'missing' | 'error' | 'unmatched' | 'invalid'
}
export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
  turn: number
  interval: number
  timestamp: string
}
export interface ToolReadEvent extends Omit<ToolCall, 'input'> {
  path: string
  startLine: number
  endLine: number
  bytes: number
  digest: string
  callOffset: number
}
export interface CompactionBoundary {
  index: number
  turn: number
  timestamp: string
}
export interface ParsedSession {
  calls: ToolCall[]
  turns: number
  reads: (ToolReadEvent & { content: string })[]
  boundaries: CompactionBoundary[]
  warnings: ParseWarning[]
}
export interface EchoMatch {
  kind: 'exact_echo' | 'overlapping_echo' | 'modified_reread'
  before: ToolReadEvent
  after: ToolReadEvent
  echoBytes: number
}
export interface IntervalSummary {
  index: number
  reads: ToolReadEvent[]
  matches: EchoMatch[]
  recoveryMatches: EchoMatch[]
  recoveryTotalReadBytes: number
  recoveryEchoBytes: number
  recoveryEchoPct: number
}
export interface FileEchoRank {
  path: string
  repeatCount: number
  echoBytes: number
  estimatedTokens: number
  fastestReturn: number
}
export interface Totals {
  echoBytes: number
  echoCount: number
  modifiedCount: number
  recoveryTotalReadBytes: number
  recoveryEchoBytes: number
  recoveryEchoPct: number
  files: FileEchoRank[]
}
export interface SessionAnalysis extends Totals {
  turns: number
  boundaries: CompactionBoundary[]
  intervals: IntervalSummary[]
  warnings: ParseWarning[]
}
export interface AggregateAnalysis extends Totals {
  sessions: SessionAnalysis[]
  compactionCount: number
  warningCount: number
}
