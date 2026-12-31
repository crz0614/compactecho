import { sha256 } from './sha256'
import type { ParsedSession, ToolCall, ParseWarning } from './types'
export const normalizePath = (s: string) =>
  s.replaceAll('\\', '/').replace(/^(\.\/)+/, '')
const positive = (x: unknown) =>
  typeof x === 'number' && Number.isSafeInteger(x) && x > 0 ? x : undefined
export function parseSession(jsonl: string): ParsedSession {
  const session: ParsedSession = {
    calls: [],
    turns: 0,
    reads: [],
    boundaries: [],
    warnings: [],
  }
  const pending = new Map<string, { call: ToolCall; line: number }>()
  const turns = new Map<string, number>()
  const { boundaries, calls, reads, warnings } = session
  for (const [i, line] of jsonl.split('\n').entries()) {
    if (!line.trim()) continue
    const warn = (code: ParseWarning['code']) =>
      warnings.push({ line: i + 1, code })
    let row
    try {
      row = JSON.parse(line)
    } catch {
      warn('malformed')
      continue
    }
    const timestamp =
      typeof row?.timestamp === 'string' &&
      /^\d{4}-\d\d-\d\dT[0-9T:.+Z-]+$/.test(row.timestamp)
        ? row.timestamp
        : ''
    if (
      row?.compactMetadata != null ||
      (row?.type === 'system' && row.subtype === 'compact_boundary') ||
      row?.isCompactSummary === true
    ) {
      if (
        !row.isCompactSummary ||
        !boundaries.length ||
        boundaries.at(-1)?.turn !== session.turns
      )
        boundaries.push({
          index: boundaries.length + 1,
          turn: session.turns,
          timestamp,
        })
      continue
    }
    if (!['assistant', 'user'].includes(row?.type)) {
      warn('unknown')
      continue
    }
    const blocks = row.message?.content
    if (!Array.isArray(blocks)) continue
    if (row.type === 'assistant') {
      const uses = blocks.filter((b) => b?.type === 'tool_use')
      if (!uses.length) continue
      const key =
        boundaries.length +
        ':' +
        (typeof row.message.id === 'string'
          ? 'id' + row.message.id
          : 'line' + i)
      if (!turns.has(key)) turns.set(key, ++session.turns)
      for (const b of uses) {
        if (
          typeof b.id !== 'string' ||
          typeof b.name !== 'string' ||
          pending.has(b.id)
        ) {
          warn('invalid')
          continue
        }
        const call = {
          id: b.id,
          name: b.name,
          input: b.input ?? {},
          interval: boundaries.length,
          turn: turns.get(key)!,
          timestamp,
        }
        calls.push(call)
        pending.set(b.id, { call, line: i + 1 })
      }
      continue
    }
    const results = blocks.filter((b) => b?.type === 'tool_result')
    for (const b of results) {
      const item = pending.get(b.tool_use_id)
      if (!item) {
        warn('unmatched')
        continue
      }
      pending.delete(b.tool_use_id)
      if (b.is_error) {
        warn('error')
        continue
      }
      const { input, ...call } = item.call
      const file = results.length === 1 ? row.toolUseResult?.file : undefined
      if (
        call.name !== 'Read' &&
        !(
          file?.filePath &&
          typeof file.content === 'string' &&
          /read/i.test(call.name)
        )
      )
        continue
      const path = file?.filePath ?? input.file_path ?? input.path
      const parts = Array.isArray(b.content)
        ? b.content
            .map((p: any) => (typeof p === 'string' ? p : p?.text))
            .filter((p: unknown) => typeof p === 'string')
        : []
      const content =
        file?.content ?? (parts.length ? parts.join('\n') : b.content)
      if (typeof path !== 'string' || !path || typeof content !== 'string') {
        warn('invalid')
        continue
      }
      const startLine = positive(file?.startLine) ?? positive(input.offset) ?? 1
      const actual = Math.max(
        1,
        content.split('\n').length - Number(content.endsWith('\n')),
      )
      const count =
        positive(file?.numLines) ??
        Math.min(actual, positive(input.limit) ?? actual)
      const data = new TextEncoder().encode(content)
      reads.push({
        ...call,
        path: normalizePath(path),
        content,
        bytes: data.length,
        digest: sha256(data),
        startLine,
        endLine: startLine + count - 1,
        callOffset: call.turn - (boundaries[call.interval - 1]?.turn ?? 0),
      })
    }
  }
  for (const { line } of pending.values())
    warnings.push({ line, code: 'missing' })
  reads.sort((a, b) => a.turn - b.turn)
  return session
}
