// Scheduler and source overlap accounting adapted from Grok Build G1 and G4.
function fail(message) {
  throw new Error(message)
}

function isSafeRelative(target) {
  if (typeof target !== 'string' || target === '' || target.trim() !== target) {
    return false
  }
  if (target.startsWith('/') || /[\x00-\x1f\x7f]/.test(target) || target.includes('\\')) {
    return false
  }
  if (/^[A-Za-z]:/.test(target)) return false
  return target.split('/').every((part) => part && !part.startsWith('.'))
}

function splitLines(text) {
  return text.split('\n')
}

function utf8(text) {
  return Buffer.byteLength(text, 'utf8')
}

function hasSubstance(line) {
  const trimmed = line.trim()
  return trimmed !== '' && !/^[{}()[\];,.:]+$/.test(trimmed)
}

function tripleKey(lines, index) {
  return lines[index] + '\n' + lines[index + 1] + '\n' + lines[index + 2]
}

function collectAnchors(lines) {
  const counts = new Map()
  for (let i = 0; i + 2 < lines.length; i++) {
    const key = tripleKey(lines, i)
    counts.set(key, (counts.get(key) || 0) + 1)
  }

  const anchors = []
  for (let i = 0; i + 2 < lines.length; i++) {
    const key = tripleKey(lines, i)
    if (counts.get(key) !== 1) continue
    const trio = [lines[i], lines[i + 1], lines[i + 2]]
    const solid = trio.filter(hasSubstance).length
    const bytes = utf8(trio[0]) + utf8(trio[1]) + utf8(trio[2])
    if (solid >= 2 && bytes >= 50) anchors.push(i)
  }
  return anchors
}

function matchedLines(sourceLines, anchors, output) {
  const outLines = splitLines(output)
  const hit = new Set()
  for (const start of anchors) {
    const a = sourceLines[start]
    const b = sourceLines[start + 1]
    const c = sourceLines[start + 2]
    for (let i = 0; i + 2 < outLines.length; i++) {
      if (outLines[i] === a && outLines[i + 1] === b && outLines[i + 2] === c) {
        hit.add(start)
        hit.add(start + 1)
        hit.add(start + 2)
        break
      }
    }
  }
  return hit
}

export function plan({ target, tickets, check } = {}) {
  if (!isSafeRelative(target)) fail('invalid target')
  if (!Array.isArray(tickets) || tickets.length < 1 || tickets.length > 8) {
    fail('invalid tickets')
  }

  const seen = new Set()
  for (const ticket of tickets) {
    if (typeof ticket !== 'string' || ticket.trim() === '') fail('empty ticket')
    if (seen.has(ticket.trim())) fail('duplicate ticket')
    seen.add(ticket.trim())
  }
  if (typeof check !== 'string' || check.trim() === '' || check.trim() !== check)
    fail('invalid check')

  if (tickets.length === 1) {
    return [
      'Edit only ' + target + '.',
      tickets[0],
      'Verify each requirement. Run: ' + check,
      'Report failures, otherwise reply briefly.',
    ].join('\n')
  }

  const listed = tickets.map((ticket, index) => `${index + 1}. ${ticket}`).join('\n')
  return [
    `Modify only ${target}. Complete all tickets below in one change.`,
    'Use the provided snapshot if present; otherwise read only the needed parts.',
    'After an edit, read a local region only when a later step needs it.',
    'Verify each ticket independently, in this order:',
    listed,
    'Run this exact command and never skip it:',
    check,
    'If verification fails, report the failure clearly. If it passes, reply briefly.',
  ].join('\n')
}

export function repeated(source, outputs) {
  if (typeof source !== 'string') fail('invalid source')
  if (!Array.isArray(outputs)) fail('invalid outputs')

  const sourceLines = splitLines(source)
  const anchors = collectAnchors(sourceLines)
  const seen = new Set()
  let matchedBytes = 0
  let repeatedBytes = 0
  let readCommands = 0

  for (const output of outputs) {
    if (typeof output !== 'string') fail('invalid output')
    const lines = matchedLines(sourceLines, anchors, output)
    if (lines.size === 0) continue
    readCommands += 1
    for (const index of lines) {
      const bytes = utf8(sourceLines[index])
      matchedBytes += bytes
      if (seen.has(index)) repeatedBytes += bytes
      else seen.add(index)
    }
  }

  return { matchedBytes, repeatedBytes, readCommands }
}
