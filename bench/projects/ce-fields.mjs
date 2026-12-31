import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const { answer } = await import(pathToFileURL(resolve('plugins/compact-tests/answer.mjs')).href)
const file = 'suites/checkout/test_cart.py'
const node = file + '::TestOrder::test_total[130::local]'
const log = [
  'collected 4 items',
  'api/test_item.py::test_item PASSED   [ 25%]',
  node + ' PASSED  [ 50%]',
  '',
  'suites/other/test_cart.py::test_total[v2] PASSED  [ 75%]',
  node + ' PASSED  [100%]',
  '=== 4 passed in 0.22s ==='
].join('\n')
const byName = {find:'test_total'}
assert.equal(answer(log, byName, 'path'), file + '\nsuites/other/test_cart.py\n' + file + '\n')
assert.equal(answer(log, {at:1}, 'path'), 'api/test_item.py\n')
assert.equal(answer(log, {find:'local'}, 'ordinal'), '2\n4\n')
assert.equal(answer(log, byName, 'ordinal'), '2\n3\n4\n')
assert.equal(answer(log, {at:4}, 'ordinal'), '4\n')
for (const key of ['ordinal','path']) {
  assert.equal(answer(log, {at:5}, key), '')
  assert.equal(answer(log, {find:'never'}, key), '')
  assert.equal(answer(log, {at:0}, key), undefined)
  assert.equal(answer(log, {at:2,find:'cart'}, key), undefined)
  assert.equal(answer(log + '\nWARNING', byName, key), undefined)
  assert.equal(answer(' ✓ a.ts > account 1ms\n Tests 1 passed (1)', {at:1}, key), undefined)
}
assert.equal(answer(log, byName, 'file'), undefined)
assert.equal(answer(log, byName, 'parameter'), '130::local\nv2\n130::local\n')
assert.equal(answer(log, {at:2}, 'id'), node+'\n')
assert.equal(answer(log, {at:1}, 'function'), 'test_item\n')
