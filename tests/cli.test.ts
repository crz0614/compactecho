import { it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import { buildSync } from 'esbuild'
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoJsonl } from '../src/core/demoData'
const home = mkdtempSync(join(tmpdir(), 'compactecho-'))
const outfile = join(home, 'test.mjs')
beforeAll(() => {
  buildSync({
    entryPoints: ['bin/compactecho.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
  })
})
afterAll(() => rmSync(home, { recursive: true, force: true }))
function run(...args: string[]) {
  return execFileSync(process.execPath, [outfile, ...args], {
    encoding: 'utf8',
    env: { ...process.env, HOME: home },
  })
}
it('demo text', () => expect(run('--demo')).toContain('79.3%'))
it('demo JSON', () =>
  expect(JSON.parse(run('--demo', '--json')).echoBytes).toBe(52200))
it('safe JSON excludes original paths and payload', () =>
  expect(run('--demo', '--json', '--redact')).not.toMatch(
    /session\.ts|requireSession|schema.sql/,
  ))
it('offline HTML', () => {
  const path = join(home, 'report.html')
  run('--demo', '--html', path)
  expect(readFileSync(path, 'utf8')).toContain('<svg')
})
it('discovers only synthetic files in a temporary home', () => {
  expect(run()).toContain('--demo')
  const dir = join(home, '.claude', 'projects', '-app')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, 'a.jsonl')
  writeFileSync(path, demoJsonl())
  expect(run('--project', '/app')).toContain('79.3%')
  expect(run(path)).toBe(run('--file', path))
})
it('escapes transcript paths in standalone HTML', () => {
  const path = join(home, 'untrusted.jsonl')
  writeFileSync(
    path,
    demoJsonl().replaceAll('src/auth/session.ts', '<script>alert(1)</script>'),
  )
  const html = join(home, 'escaped.html')
  run(path, '--html', html)
  const report = readFileSync(html, 'utf8')
  expect(report).not.toContain('<script>')
  expect(report).toContain('&lt;script&gt;')
})
