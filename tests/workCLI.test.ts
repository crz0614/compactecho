import { afterAll, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'work-cli-'))
const entry = join(process.cwd(), 'bin/compactecho-work.mjs')
const job = {
  target: 'cart.js',
  tickets: ['Round cents.', 'Keep free orders at zero.'],
  check: 'npm test',
}
afterAll(() => rmSync(dir, { recursive: true, force: true }))
writeFileSync(join(dir, 'cart.js'), 'export const sourceOnly = 42')
writeFileSync(join(dir, 'job.json'), JSON.stringify(job))
symlinkSync('cart.js', join(dir, 'link.js'))
const fixture = `
const fs = require('fs')
const prompt = fs.readFileSync(0,'utf8')
if (process.argv.slice(2).join(' ') !== 'exec --json -' || !prompt.includes('Round cents.') ||
    !prompt.includes('Keep free orders at zero.') || prompt.includes('sourceOnly')) process.exit(8)
const scenario = process.env.SCENARIO
const item = details => console.log(JSON.stringify({type:'item.completed',item:details}))
item({type:'agent_message',text:'check complete'})
if (scenario==='reordered') console.log(JSON.stringify({type:'turn.completed'}))
item({type:'command_execution',status:scenario==='conflict'?'failed':'completed',command:scenario==='mismatch' ? 'echo npm test' : "/bin/zsh -lc 'npm test'",exit_code:scenario==='bad'?1:0})
if (scenario==='shell-edit') {
  setTimeout(() => {
    fs.appendFileSync('cart.js', ' // changed')
    item({ type:'command_execution', command:'node format.js',exit_code:0 })
    console.log(JSON.stringify({type:'turn.completed'}))
  },200)
} else if (scenario==='late') item({type:'file_change'})
if (!['cut','shell-edit','reordered'].includes(scenario)) console.log(JSON.stringify({type:'turn.completed'}))
if (scenario==='failure') process.exit(7)
`
writeFileSync(join(dir, 'codex'), '#!' + process.execPath + '\n' + fixture, { mode: 0o700 })
function run(args: string[], scenario = '', data: unknown = job) {
  return spawnSync(process.execPath, [entry, ...args], {
    cwd: dir,
    env: { PATH: dir, SCENARIO: scenario },
    input: JSON.stringify(data),
    encoding: 'utf8',
    timeout: 8000,
  })
}
it('previews locally from stdin or a file, only including code on opt-in', () => {
  const a = run(['-'])
  expect(a.status).toBe(0)
  expect(a.stdout).toEqual(run(['job.json']).stdout)
  expect(a.stdout).not.toContain('sourceOnly')
  expect(run(['--attach', '-']).stdout).toContain('sourceOnly')
  expect(run(['--run', '-'], '', { ...job, target: 'link.js' }).status).toBe(2)
  expect(run(['--run', '-'], '', { ...job, extra: 'lost instruction' }).status).toBe(2)
})
it('sends exactly one combined request on stdin and propagates the agent status', () => {
  const ok = run(['--run', '-'])
  expect(ok.status).toBe(0)
  expect(ok.stdout).toBe('check complete\n')
  expect(run(['--run', '-'], 'failure').status).toBe(7)
})
it('reports missing, stale, ambiguous and failed checks as unverified', () => {
  for (const s of ['mismatch', 'bad', 'cut', 'late', 'conflict', 'shell-edit']) {
    const r = run(['--run', 'job.json'], s)
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('could not confirm')
  }
})
it('rejects a check arriving after the end of a turn', () => {
  expect(run(['--run', '-'], 'reordered').status).not.toBe(0)
})
it('combines separate jobs into the same single brief and refuses incompatible jobs', () => {
  const first = { ...job, tickets: [job.tickets[0]] }
  const second = { ...job, tickets: [job.tickets[1]] }
  writeFileSync(join(dir, 'first.json'), JSON.stringify(first))
  expect(run(['first.json', '-'], '', second).stdout).toEqual(run(['job.json']).stdout)
  expect(run(['--run', 'first.json', '-'], '', second).status).toBe(0)
  for (const other of [
    first,
    { ...second, check: 'npm run build' },
    { ...second, target: 'other.js' },
  ])
    expect(run(['--run', 'first.json', '-'], '', other).status).toBe(2)
})
it('keeps the unbatched control prompt for one request', () => {
  const one = run(['-'], '', { ...job, tickets: ['Round cents.'] })
  expect(one.stdout).toEqual(
    'Edit only cart.js.\nRound cents.\nVerify each requirement. Run: npm test\nReport failures, otherwise reply briefly.\n',
  )
})
