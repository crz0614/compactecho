import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const { default: ms } = await import(pathToFileURL(resolve('index.js')).href)
for (const [value, expected] of [
  ['+100', 100], ['+.25h', 900000], ['+2   DAYS', 172800000],
  [' 1s ', undefined], ['+1s ', undefined],
  ['-3w', -1814400000], ['2   m', 120000], [1234,'1s']
]) assert.equal(ms(value), expected, JSON.stringify(value))
for (const input of ['++4s', '+-4s', '-+4s', '+ 4s', '+', '1\tmin', '1\n2h', '2s extra'])
  assert.equal(ms(input), undefined, input)
assert.throws(() => ms(''))
assert.throws(() => ms(NaN))
