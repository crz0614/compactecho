import { afterAll, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'

const tmp = mkdtempSync(join(tmpdir(), 'compactecho-hook-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))
const script = join(process.cwd(), 'plugins/compact-tests/compact-tests.mjs')
const { fold }: { fold: (log: string, path: string) => string | undefined } = await import(pathToFileURL(script).href)
const preview = (log: string) => fold(log, '/fixture/test.log')
const passes = Array.from({length: 60}, (_, i) => ' ✓ tests/one.test.ts > example ' + i + ' 1ms')
const vitest = [...passes,' Test Files  1 passed (1)',' Tests  60 passed (60)'].join('\n')
const pyRows = passes.map((_, i) => 'test_x.py::test_id[' + i + '] PASSED    [' +
  String(Math.floor((i + 1) * 100 / passes.length)).padStart(3) + '%]')
const pytest = ['collecting ... collected 60 items', ...pyRows, '==== 60 passed in 0.21s ===='].join('\n')
function hook(input: unknown, full = false) {
  return execFileSync(process.execPath, [script], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    env: { ...process.env, TMPDIR: tmp, COMPACTECHO_FULL: full ? '1' : '0' },
    encoding: 'utf8',
  })
}
const event = {
  session_id: 'test-01', tool_name: 'Bash', hook_event_name: 'PostToolUse',
  tool_input: { command: 'npm test' },
  tool_response: { stdout: vitest, stderr: '', interrupted: false, isImage: false, exitCode: 0, meta: 12 },
}
const change = (patch: object) => ({...event, tool_response: {...event.tool_response, ...patch}})
it.each([
  ['npm test', vitest], ['npx vitest run --reporter=verbose', vitest], ['vitest --reporter=verbose', vitest],
  ['python3 -m pytest -v', pytest], ['pytest -v', pytest],
])('preserves the original and summary for %s', (command, stdout) => {
  const input = {...change({stdout}), tool_input: {command}}
  const result = JSON.parse(hook(input)).hookSpecificOutput
  expect(result.hookEventName).toBe('PostToolUse')
  const out = result.updatedToolOutput
  expect(out).toEqual({...event.tool_response, stdout: expect.any(String)})
  expect(out.stdout).toContain('60 passed')
  expect(out.stdout).toContain((stdout === pytest ? 58 : 60) + ' pass rows folded')
  expect(out.stdout.length).toBeLessThan(stdout.length - 512)
  const path = out.stdout.split('Full test output: ')[1]
  expect(readFileSync(path,'utf8')).toBe(stdout)
  expect(statSync(path).mode & 0o777).toBe(0o600)
  expect(statSync(dirname(path)).mode & 0o777).toBe(0o700)
  hook({session_id:'other', hook_event_name:'SessionEnd'})
  expect(existsSync(path)).toBe(true)
  hook({session_id:event.session_id, hook_event_name:'SessionEnd'})
  expect(existsSync(path)).toBe(false)
})
it('retains non-test lines even between two folded groups', () => {
  const stdout = vitest.replace(passes[25], 'unique output\n'+passes[25])
  const out = JSON.parse(hook(change({stdout}))).hookSpecificOutput.updatedToolOutput.stdout
  expect(out).toContain('PASS tests/one.test.ts (25)\n  example 0 1ms')
  expect(out).toContain('example 24 1ms\nunique output\n  PASS tests/one.test.ts (35)\n  example 25 1ms')
})
it('passes through diagnostic output, inconsistent totals, and incomplete runs', () => {
  for (const patch of [
    {exitCode:1}, {exitCode:null}, {exit_code:1}, {returncode:1}, {signal:'SIGTERM'}, {timedOut:true},
    {stderr:'message'}, {interrupted:true}, {backgroundTaskId:'bg'}, {isError:true}, {persistedOutputPath:'/x.log'},
    {stdout:'short'}, {stdout:vitest.replace('(60)', '(61)')}, {stdout:vitest.replace(passes[5], '...')},
    {stdout:'WARNING: file not loaded\n'+vitest}, {stdout:vitest.replace(passes[30], '1 skipped\n'+passes[30])},
    {stdout:vitest+'\nbenchmark results'}, {stdout:vitest+'\nfailed'}, {stdout:vitest+'\n1 error'},
    {stdout:'\u001b[0m'+vitest}, {stdout:vitest, truncated:true}, {isImage:true},
  ]) expect(hook(change(patch))).toBe('')
})
it('never touches native reads, compound commands, or explicit passthrough', () => {
  for (const command of ['cat foo', 'npm test | tail', 'npm test && echo ok', 'npm test # full', 'npm test; exit 0'])
    expect(hook({...event, tool_input:{command}})).toBe('')
  expect(hook({...event, tool_name:'Read'})).toBe('')
  expect(hook({...event, hook_event_name:'PostToolUseFailure'})).toBe('')
  expect(hook(event,true)).toBe('')
  expect(hook('invalid json')).toBe('')
  expect(hook(change({stdout:'a'.repeat(2*1024*1024)}))).toBe('')
  expect(hook({...event, session_id:null})).toBe('')
})

it('keeps a 120ms outlier even with three 10s cases and preserves the 100ms boundary', () => {
  const timings = [...Array(95).fill(10), 100, 120, 10000, 10000, 10000]
  const rows = timings.map((ms, i) => ' ✓ tests/speed.test.ts > case ' + i + ' ' + ms + 'ms')
  const log = [...rows, ' Test Files  1 passed (1)', ' Tests  100 passed (100)'].join('\n')
  const out = preview(log)
  expect(out).toContain('  PASS tests/speed.test.ts (95)\n  case 0 10ms')
  expect(out).toContain('case 94 10ms\n' + rows.slice(-5).join('\n'))
  expect(out).toContain('95 pass rows folded')
  expect(out).toContain('100 passed (100)')
  expect(preview(log.replaceAll(' 10ms', ' 101ms'))).toBeUndefined()
})

it('preserves the three slowest distinct subthreshold cases in their original order', () => {
  const ms = [2.1, 89, 16, 21.5]
  const log = ms.reduce((text, duration, i) => text.replace(passes[i], passes[i].replace('1ms', duration + 'ms')), vitest)
  const out = preview(log)
  expect(out).toContain('56 pass rows folded')
  expect(out).toContain('example 1 89ms\n ✓ tests/one.test.ts > example 2 16ms\n ✓ tests/one.test.ts > example 3 21.5ms')
  expect(out).toContain('example 0 2.1ms')
})

it('retains the pytest duration table and handles repeated percentages in large runs', () => {
  const table = '==== slowest 2 durations ====\n0.55s call     test_x.py::test_id[25]\n0.08s setup    test_x.py::test_id[0]'
  expect(preview(pytest.replace('==== 60', table + '\n==== 60'))).toContain(table)
  const rows = Array.from({length: 200}, (_, i) => 'test_x.py::test_id[' + i + '] PASSED    [' + Math.floor((i + 1) / 2) + '%]')
  expect(preview(rows.join('\n') + '\n==== 200 passed in 0.21s ====')).toContain('198 pass rows folded')
})

it('requires a consistent run, including file, collection and progress counts', () => {
  for (const log of [
    pytest.replace('60 items','61 items'), pytest.replace('[100%]', '[ 99%]'), pytest.replace('[ 50%]','[101%]'),
    pytest.replace('[ 50%]', '[  4%]'), pytest.replace('0.21s', '..s'), pytest.replace('60 passed', '59 passed'),
    pytest + '\n' + pyRows[0], pytest + '\n==== 60 passed in 0.3s ====',
    vitest.replace('1 passed (1)', '1 passed (2)'), vitest.replace('1 passed (1)', '2 passed (2)'),
    vitest.replace('60 passed (60)', '59 passed (59)'), vitest + '\n Tests  60 passed (60)',
    vitest + '\n ✓ tests/one.test.ts > incomplete', vitest + '\n' + pyRows[0],
    '.'.repeat(100) + '\n100 passed in 0.01s', ' ✓ tests/one.test.ts (60 tests)\n Tests  60 passed (60)',
  ]) expect(preview(log)).toBeUndefined()
})

it('leaves non-clean runs, colored reports and short output intact', () => {
  for (const clue of ['✗', '×', '⚠', 'XFAIL', 'XPASS', 'RERUN', 'retrY', '2 skipped', 'UserWarning:',
    'stderr', 'flaky test', 'cancelled', 'interrupted', 'timeout', 'truncated', '1 deselected', 'exit code 1', 'SIGTERM', '\x1b[31m', '\0', '\r']) {
    expect(preview(vitest + '\n' + clue)).toBeUndefined()
  }
  const cases = passes.slice(0,9).map(s => s + ' '.repeat(200))
  expect(preview([...cases, ' Tests  9 passed (9)'].join('\n'))).toBeUndefined()
  expect(preview([...passes.slice(0,10), ' Tests  10 passed (10)'].join('\n'))).toBeUndefined()
  expect(preview('a'.repeat(2 * 1024 * 1024) + vitest)).toBeUndefined()
})

it('allows a success hook without a separate exit code and bypasses failure events', () => {
  const input = change({exitCode:undefined})
  expect(JSON.parse(hook(input)).hookSpecificOutput.updatedToolOutput.stdout).toContain('60 pass rows folded')
  expect(hook({...input, hook_event_name:'PostToolUseFailure'})).toBe('')
  hook({session_id:event.session_id, hook_event_name:'SessionEnd'})
})

it('only runs the hook as an entrypoint, including via symlink', () => {
  const opts = { input:JSON.stringify(event), encoding:'utf8' as const, env:{...process.env, TMPDIR:tmp} }
  const src = 'await import(' + JSON.stringify(pathToFileURL(script).href) + '); for await (const chunk of process.stdin) process.stdout.write(chunk)'
  expect(execFileSync(process.execPath, ['--input-type=module','-e',src], opts)).toBe(opts.input)
  const link = join(tmp, 'linked-plugin.mjs')
  symlinkSync(script,link)
  expect(execFileSync(process.execPath, [link], opts)).toContain('60 pass rows folded')
  hook({session_id:event.session_id, hook_event_name:'SessionEnd'})
})

it('retains a passing case about a diagnostic without losing unrelated savings', () => {
  const line = ' ✓ tests/one.test.ts > handles failure events 1ms'
  const out = preview(vitest.replace(passes[30], line))
  expect(out).toContain(line)
  expect(out).toContain('59 pass rows folded')
  expect(preview(vitest.replace(passes[30], '⚠ diagnostic'))).toBeUndefined()
})

it('retains common parameterized names and never attributes mixed rows to one test', () => {
  const compact = preview(pytest)
  expect(compact).toContain('PASS test_x.py (58) ::test_id')
  expect(compact).toContain(pyRows[0])
  expect(compact).toContain(pyRows[59])
  expect(compact).toContain('::test_id[1] to ::test_id[58] (inclusive, step 1)')
  const mixed = pytest.replace('test_id[5]', 'test_other[5]')
  expect(preview(mixed)).not.toContain('PASS test_x.py (58) ::test_id')
  const nested = pytest.replaceAll('test_id[', 'TestCart::test_add[')
  expect(preview(nested)).toContain('::TestCart::test_add')
})

it('keeps literal parameter IDs and order whenever a decimal range is ambiguous', () => {
  for (const id of ['[037]', '[92]', '[36]', '[37a]', '[x::a.py::b]', '[[nested]]', '[a > b]', '[货币:¥]', '[x PASSED y]']) {
    const changed = pytest.replace('test_id[37]', 'test_id' + id)
    const out = preview(changed)
    expect(out).not.toContain('step 1')
    expect(out).toContain('test_id[36]\n  test_id' + id + '\n  test_id[38]')
  }
})
it('keeps every opaque pytest name and never merges across a file boundary', () => {
  const titles = pyRows.map((_, i) => 'TestCart::test_case_' + (93 * i % 101))
  const log = pyRows.map((line,i) => line.replace('test_id['+i+']', titles[i])
    .replace('test_x.py', i < 30 ? 'test_x.py' : 'test_y.py'))
  const out = preview([...log, '=== 60 passed in 0.21s ==='].join('\n'))
  expect(out).toContain('PASS test_x.py (29)\n  '+titles.slice(1,30).join('\n  '))
  expect(out).toContain('PASS test_y.py (29)\n  '+titles.slice(30,-1).join('\n  '))
})
it('keeps duplicate Vitest names with suite hierarchy, printed order, and timing', () => {
  const log = vitest.replace('example 22 1ms', 'cart > token > reused 0.91ms')
    .replace('example 23 1ms', 'cart > token > reused 0.25ms')
  expect(preview(log)).toContain('cart > token > reused 0.91ms\n  cart > token > reused 0.25ms')
})
it('leaves selected or diagnostic runs intact in the hook', () => {
  for (const command of ['pytest -k key', 'pytest -m smoke', 'pytest -v test_x.py::test_id',
    'python3 -m pytest --durations=3', 'vitest -t cart', 'npm test -- --testNamePattern=cart', 'vitest --watch'])
    expect(hook({...event,tool_input:{command}})).toBe('')
})
