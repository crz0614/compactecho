import { expect, it } from 'vitest'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const { answer } = await import(pathToFileURL(join(process.cwd(), 'plugins/compact-tests/answer.mjs')).href)
const node = 'a.py::Outer::TestOrders::test_订单[a::b [x] PASSED .*]'
const log = [
  node + ' PASSED [ 25%]',
  'b.py::test_order[sku-079-123] PASSED [ 50%]',
  node + ' PASSED [ 75%]',
  'b.py::test_order PASSED [100%]',
  '=== 4 passed in 0.01s ===',
].join('\n')

it('answers exact pytest lookups locally in printed order, including duplicates', () => {
  expect(answer(log, { at: 1 }, 'function')).toBe('test_订单\n')
  expect(answer(log, { find: 'sku-079-' }, 'parameter')).toBe('sku-079-123\n')
  expect(answer(log, { find: '.*' }, 'parameter')).toBe('a::b [x] PASSED .*\na::b [x] PASSED .*\n')
  expect(answer(log, { find: '::test_' }, 'function')).toBe('test_订单\ntest_order\ntest_订单\ntest_order\n')
  expect(answer(log, { at: 3 }, 'id')).toBe(node + '\n')
  expect(answer(log, { find: 'SKU-' }, 'id')).toBe('')
  expect(answer(log, { at: 5 }, 'function')).toBe('')
})

it('rejects partial results, ambiguous requests and unsupported fields', () => {
  expect(answer(log, { find: 'b.py' }, 'parameter')).toBeUndefined()
  expect(answer(log.replace('sku-079-123]', 'abc'), { at: 2 }, 'function')).toBeUndefined()
  expect(answer(log, { at: 1 }, 'file')).toBeUndefined()
  for (const query of [null, {}, { at: 0 }, { at: 1.1 }, { find: ' ' }, { at: 1, find: 'x' }])
    expect(answer(log, query, 'id')).toBeUndefined()
  for (const text of [log.split('===')[0], log + '\nWARNING', ' ✓ a.ts > case 1ms\n Tests 1 passed (1)'])
    expect(answer(text, { at: 1 }, 'id')).toBeUndefined()
})
