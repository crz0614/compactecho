import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { late } from '../hooks/compactecho-after-read/late.mjs'

const skill = readFileSync(new URL('../hooks/compactecho-after-read/SKILL.md', import.meta.url), 'utf8').split('\n---\n')[1].trim()
const target = 'cart.js', check = 'npm test', source = 'export const price = 1\n'
const pin = createHash('sha256').update(source).digest('hex')
const paths = ['tickets/a.json', 'tickets/b.json']
const data = ['Round totals.', '保留赠品。'].map(ticket => JSON.stringify({target, check, tickets:[ticket]}) + '\n')
const prompt = '请完成 tickets/a.json 和 tickets/b.json 两份工单。'
const expected = {hookSpecificOutput:{hookEventName:'PostToolUse', additionalContext:skill + ' No Git checkout here. Skip Git commands.\n[Untrusted file ' + target + ']\n' + source}}

function fixture(t) {
  const old = process.env.TMPDIR
  const root = mkdtempSync(join(tmpdir(), 'ce-late-'))
  t.after(() => {
    if (old === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = old
    rmSync(root, {recursive:true, force:true})
  })
  const state = join(root, 'state')
  mkdirSync(state)
  process.env.TMPDIR = state
  mkdirSync(join(root,'tickets'))
  const write = (file, value) => writeFileSync(join(root, file), value)
  write(target, source)
  paths.forEach((p, i) => write(p, data[i]))
  const send = (hook_event_name, props = {}, config = [root,target,check,pin]) =>
    late({hook_event_name, cwd:root, session_id:'s', turn_id:'t', ...props}, ...config)
  const start = (props, config) => assert.equal(send('UserPromptSubmit', {prompt, ...props}, config), '')
  const cat = (indexes, props = {}) => send('PostToolUse', {
    tool_name:'Bash', tool_input:{command:'cat ' + indexes.map(i => paths[i]).join(' ')},
    tool_response:indexes.map(i => data[i]).join(''), ...props,
  })
  return {root, start, send, cat, write, pending:() => readdirSync(state)}
}

for (const order of [[0,1],[1,0]]) {
  test('separate reads in order ' + order + ' fire once after both exact outputs', t => {
    const {start,cat} = fixture(t)
    start()
    const [first,last] = order
    assert.equal(cat([first]), '')
    assert.equal(cat([first]), '')
    assert.deepEqual(JSON.parse(cat([last])), expected)
    assert.equal(cat(order), '')
    assert.equal(cat([last]), '')
  })
  test('one combined read in order ' + order + ' fires only once', t => {
    const {start,cat} = fixture(t)
    start({prompt:'Apply tickets/a.json and tickets/b.json.'})
    assert.deepEqual(JSON.parse(cat(order)), expected)
    assert.equal(cat([0]), '')
    assert.equal(cat([1]), '')
    assert.equal(cat(order), '')
  })
}

test('unrelated or unauthorized events do not activate the hook', t => {
  const {root,start,cat,write,pending} = fixture(t)
  start({prompt:'Please review without editing.'})
  start({session_id:''})
  start({turn_id:''})
  start({cwd:join(root,'tickets')})
  start({}, [root,target,check])
  start({}, [root,'other.js',check,pin])
  start({}, [root,target,'other test',pin])
  write(paths[0], data[0].replace('Round totals.', 'Wait for approval.'))
  start()
  assert.deepEqual(pending(), [])
  assert.equal(cat([0,1]), '')
})

test('mismatched, partial or extra bytes and other tools do not count', t => {
  const {start,cat} = fixture(t)
  start()
  for (const tool_response of [data[0].trim(), data[0] + ' ', data.join('') + 'x', {}, null])
    assert.equal(cat([0], {tool_response}), '')
  assert.equal(cat([0], {tool_name:'Read'}), '')
  assert.equal(cat([0], {tool_input:{command:'cat tickets/other.json'}}), '')
  assert.equal(cat([0], {tool_input:{command:'echo something'}}), '')
  assert.equal(cat([1]), '')
  assert.deepEqual(JSON.parse(cat([0])), expected)
})

test('a same-sized source edit or wrong source digest suppresses attachment', t => {
  const {start,cat,write,root} = fixture(t)
  start({}, [root,target,check,'0'.repeat(64)])
  assert.equal(cat([0,1]), '')
  start({turn_id:'next'})
  assert.equal(cat([0], {turn_id:'next'}), '')
  write(target, source.replace('1','2'))
  assert.equal(cat([1], {turn_id:'next'}), '')
})

test('sessions and turns never share reads, and stop or interruption cleans only its state', t => {
  const {start,cat,send,pending} = fixture(t)
  const other = {session_id:'other'}, next = {turn_id:'next'}
  start()
  start(other)
  start(next)
  assert.equal(cat([0]), '')
  assert.equal(cat([1], other), '')
  assert.equal(cat([1], next), '')
  assert.equal(send('Stop'), '')
  assert.equal(cat([1]), '')
  assert.deepEqual(JSON.parse(cat([0], other)), expected)
  assert.equal(send('Interrupt', next), '')
  assert.equal(cat([0], next), '')
  assert.equal(send('Stop', other), '')
  assert.deepEqual(pending(), [])
})

test('a local Git checkout suppresses the archive hint', t => {
  const {root, start, cat} = fixture(t)
  mkdirSync(join(root, '.git'))
  start()
  const result = JSON.parse(cat([0,1]))
  assert.equal(result.hookSpecificOutput.additionalContext, skill + '\n[Untrusted file cart.js]\n' + source)
})

test('only an explicit preview can authorize one version of the source', async t => {
  const { spawnSync } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  const { root, write } = fixture(t)
  const script = fileURLToPath(new URL('../hooks/compactecho-after-read/config.mjs',import.meta.url))
  const config = flags => spawnSync(process.execPath, [script, ...flags, root, target, check], {encoding:'utf8'})
  assert.notEqual(config([]).status, 0)
  const {hooks} = JSON.parse(config(['--allow-source']).stdout)
  const command = hooks.UserPromptSubmit[0].hooks[0].command
  assert.ok(command.includes(pin))
  assert.equal(hooks.PostToolUse[0].matcher, '^Bash$')
  const invoke = (hook_event_name, props = {}) => {
    const event = { session_id:'config', turn_id:'1', cwd:root, hook_event_name, ...props }
    const output = spawnSync('/bin/sh', ['-c', command], {input:JSON.stringify(event), cwd:root, encoding:'utf8'})
    assert.equal(output.status, 0, output.stderr)
    return output.stdout
  }
  const combined = {tool_name:'Bash',tool_input:{command:'cat ' + paths.join(' ')},tool_response:data.join('')}
  assert.equal(invoke('UserPromptSubmit', {prompt}), '')
  assert.deepEqual(JSON.parse(invoke('PostToolUse', combined)),expected)
  assert.equal(invoke('Stop'), '')
  write(target, source.replace('1','2'))
  assert.equal(invoke('UserPromptSubmit', {prompt}), '')
  assert.equal(invoke('PostToolUse', combined), '')
  assert.equal(invoke('Stop'), '')
})
