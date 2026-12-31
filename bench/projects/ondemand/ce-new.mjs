import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const { parseReport, maxBytes } = await import(
  pathToFileURL(resolve('plugins/compact-tests/report.mjs')).href
)

const bom = '\uFEFF'
const py = [
  'a.py::test_save PASSED [ 50%]',
  'b.py::test_read[商品] PASSED [100%]',
  '=== 2 passed in 0.05s ===',
].join('\n')
const vi = [
  ' ✓ cart.ts > totals 0.8ms',
  ' ✓ order.ts > payment 2ms',
  ' Test Files  2 passed (2)',
  ' Tests  2 passed (2)',
].join('\n')

for (const text of [py, vi]) {
  const plain = parseReport(text)
  assert.equal(plain.rows.length, 2)
  assert.deepEqual(plain.lines, text.split('\n'))
  const windows = text.replaceAll('\n', '\r\n')
  for (const input of [windows, text.replace('\n', '\r\n'), bom + text, bom + windows])
    assert.deepEqual(parseReport(input), plain)
  for (const bad of [text.replace('\n', '\r'), text.replace('\n', '\r\r\n'), bom + windows + '\r\nWARNING'])
    assert.equal(parseReport(bad), undefined)
}

const embedded = py.replace('商品', '商' + bom + '品')
assert.equal(parseReport(bom + embedded).rows[1].id, 'b.py::test_read[商' + bom + '品]')
assert.equal(maxBytes, 2 * 1024 * 1024)
const gap = maxBytes - Buffer.byteLength(py)
const full = ' '.repeat(4095).concat('\n').repeat(Math.floor(gap / 4096)) +
  ' '.repeat(gap % 4096 - 1) + '\n' + py
assert.equal(Buffer.byteLength(full), maxBytes)
assert.equal(parseReport(full).rows.length, 2)
assert.equal(parseReport(bom + full), undefined)
assert.equal(parseReport(full.replace('\n', '\r\n')), undefined)
