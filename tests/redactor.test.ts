import { it, expect } from 'vitest'
import {
  redactHomePath,
  anonymizePathForShare as alias,
} from '../src/core/redactor'
it.each(['/Users/sam/a.ts', '/home/sam/a.ts', 'C:\\Users\\sam\\a.ts'])(
  'home %s',
  (p) => expect(redactHomePath(p)).toBe('~/a.ts'),
)
it('strips repository prefixes', () =>
  expect(redactHomePath('/home/kim/repos/app/src/a.ts')).toBe(
    '<repo>/src/a.ts',
  ))
it('aliases deterministically', () => {
  const p = 'src/payroll/secret.ts'
  expect(alias(p)).toBe(alias(p))
  expect(alias(p)).toMatch(/^src\/mod-\w+\/file-\w+\.ts$/)
  expect(alias(p)).not.toBe(alias(p + 'x.ts'))
})
