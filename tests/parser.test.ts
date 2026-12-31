import { it, expect } from 'vitest'
import { parseSession } from '../src/core/parser'
import { lines, assistant, tool, result, boundary } from './fixture'
it('normalizes UTF-8 array reads and supports extra fields', () => {
  const s = parseSession(
    lines(
      { ...assistant(tool('x', 'Read', 3)), extra: true },
      result('x', [{ type: 'text', text: '🐈\n猫' }]),
    ),
  )
  expect(s.reads[0]).toMatchObject({
    path: 'src/x.ts',
    bytes: 8,
    startLine: 3,
    endLine: 4,
  })
})
it('prefers structured file contents', () => {
  const s = parseSession(
    lines(assistant(tool('a')), {
      ...result('a', 'wrapped'),
      toolUseResult: {
        file: { filePath: 'p', content: 'ok', startLine: 5, numLines: 1 },
      },
    }),
  )
  expect(s.reads[0]).toMatchObject({ path: 'p', bytes: 2, endLine: 5 })
})
it.each([boundary, { compactMetadata: {} }, { isCompactSummary: true }])(
  'boundary %o',
  (b) => expect(parseSession(lines(b)).boundaries).toHaveLength(1),
)
it('recovers after bad data', () => {
  const s = parseSession(
    lines(
      null,
      { type: 'future' },
      assistant(tool('a'), tool('b')),
      result('a', 'failed', true),
      result('c', 'x'),
    ) + '\n{',
  )
  expect(s.warnings.map((w) => w.code)).toEqual([
    'unknown',
    'unknown',
    'error',
    'unmatched',
    'malformed',
    'missing',
  ])
  expect(s.reads).toHaveLength(0)
})
it('groups split tool blocks by message id and skips summary duplicates', () => {
  const part = (id: string) => ({
    type: 'assistant',
    message: { id: 'same', content: [tool(id)] },
  })
  const s = parseSession(
    lines(
      boundary,
      { isCompactSummary: true },
      part('x'),
      part('y'),
      result('y', 'Y'),
      result('x', 'X'),
    ),
  )
  expect(s.turns).toBe(1)
  expect(s.boundaries).toHaveLength(1)
  expect(s.reads.map((r) => r.callOffset)).toEqual([1, 1])
})
