import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const { default: ms } = await import(pathToFileURL(resolve('index.js')).href)

for (const [value, expected] of [
  ['1us', 0.001], ['250 µs', 0.25], ['-1250.5   US', -1.2505],
  ['.5 µS', 0.0005], ['1 microsecond', 0.001], ['2000 MicroSeconds', 2],
  ['1' + ' '.repeat(97) + 'us', 0.001],
  ['1' + ' '.repeat(98) + 'us', undefined],
  ['1 usec', undefined], ['1 ms', 1], ['1m', 60000], ['-2w', -1209600000],
]) assert.equal(ms(value), expected, JSON.stringify(value))

const day = 86400000
for (const [value, short, long] of [
  [0, '0ms', '0 ms'], [0.5, '0.5ms', '0.5 ms'], [1000, '1s', '1 second'],
  [7 * day - 1, '7d', '7 days'], [7 * day, '1w', '1 week'],
  [-7 * day, '-1w', '-1 week'], [9 * day, '1w', '1 week'],
  [10.5 * day, '2w', '2 weeks'], [-14 * day, '-2w', '-2 weeks'],
  [26 * day, '4w', '4 weeks'],
]) {
  assert.equal(ms(value, {weeks:true}), short)
  assert.equal(ms(value, {weeks:true, long:true}), long)
}
assert.equal(ms(7 * day), '7d')
assert.equal(ms(14 * day, {weeks:false,long:true}), '14 days')
assert.equal(ms('2w', {weeks:true}), 14 * day)
assert.equal(ms('500 us', {weeks:true,long:true}), 0.5)
assert.throws(() => ms('', {weeks:true}))
