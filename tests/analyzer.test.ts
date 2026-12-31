import { it, expect } from 'vitest'
import { parseSession } from '../src/core/parser'
import { analyzeSession, analyzeSessions } from '../src/core/analyzer'
import { demoSession } from '../src/core/demoData'
import { lines, assistant, tool, read, boundary } from './fixture'
const analyze = (...rows: unknown[]) =>
  analyzeSession(parseSession(lines(...rows)))
it('counts the exact repeat once across multiple candidates', () => {
  const a = analyze(
    ...read('x', '猫'),
    boundary,
    ...read('y', 'x'),
    boundary,
    ...read('z', '猫'),
  )
  expect(a).toMatchObject({
    echoBytes: 3,
    modifiedCount: 1,
    recoveryEchoPct: 75,
  })
  expect(a.intervals[2].matches[0].before.turn).toBe(1)
})
it('counts only common lines, excluding disjoint ranges and edits', () => {
  const a = analyze(
    ...read('a', 'a\nb\nc'),
    boundary,
    ...read('b', 'b\nc\nd', 2),
    ...read('c', 'new', 8),
    ...read('d', 'b\nX', 2),
  )
  expect(a).toMatchObject({ echoBytes: 3, modifiedCount: 1, echoCount: 1 })
  expect(a.intervals[1].matches[0].kind).toBe('overlapping_echo')
})
it('counts parallel calls once and stops after five', () => {
  const a = analyze(
    ...read('x', 'a'),
    boundary,
    assistant(tool('a', 'Grep'), tool('b', 'Bash')),
    ...[2, 3, 4].map((n) => assistant(tool(String(n), 'Glob'))),
    ...read('y', 'a'),
    ...read('z', 'a'),
  )
  expect(a).toMatchObject({
    echoCount: 2,
    recoveryEchoBytes: 1,
    recoveryTotalReadBytes: 1,
  })
  expect(a.files[0].fastestReturn).toBe(5)
})
it('isolates sessions and weights recovery by bytes', () => {
  const a = analyzeSessions([
    demoSession(),
    parseSession(lines(boundary, ...read('a', 'x'))),
  ])
  expect(a).toMatchObject({
    echoBytes: 52200,
    recoveryEchoBytes: 52200,
    recoveryTotalReadBytes: 65800,
    echoCount: 5,
    modifiedCount: 1,
    compactionCount: 3,
    warningCount: 1,
  })
  expect(a.files[0]).toMatchObject({
    path: 'src/auth/session.ts',
    echoBytes: 28400,
    fastestReturn: 1,
  })
  expect(a.recoveryEchoPct).toBeCloseTo(79.33)
})
it('reports finite empty totals', () =>
  expect(analyze(boundary).recoveryEchoPct).toBe(0))
it('pins the synthetic timeline and individual file sizes', () => {
  const a = analyzeSession(demoSession())
  expect(a.turns).toBe(38)
  expect(a.boundaries.map((b) => b.turn)).toEqual([14, 28])
  expect(
    a.intervals
      .slice(1)
      .map((i) =>
        i.recoveryMatches.map((m) => [m.after.callOffset, m.echoBytes]),
      ),
  ).toEqual([
    [
      [1, 14200],
      [2, 11800],
      [4, 3400],
    ],
    [
      [1, 14200],
      [3, 8600],
    ],
  ])
  expect(
    a.intervals[1].matches.find((m) => m.kind === 'modified_reread')?.after
      .path,
  ).toBe('src/api/routes.ts')
})
it('does not mix two files with the same content', () => {
  const data = parseSession(
    lines(...read('a', 'one'), boundary, ...read('b', 'one')),
  )
  data.reads[1].path = 'different.ts'
  expect(analyzeSession(data).echoCount).toBe(0)
})
