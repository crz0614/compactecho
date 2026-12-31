import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const { default: ms } = await import(pathToFileURL(resolve('index.js')).href)
for (const [value, number, unit, long] of [
  [0,'0','ms','0 ms'], [-0,'0','ms','0 ms'], [0.25,'0.25','ms','0.25 ms'],
  [80,'80','ms','80 ms'], [-80,'-80','ms','-80 ms'],
  [1500,'2','s','2 seconds'], [-1100,'-1','s','-1 second'],
  [60000,'1','m','1 minute'], [3600000,'1','h','1 hour'],
  [-86400000,'-1','d','-1 day'], [234234234,'3','d','3 days']
]) {
  assert.equal(ms(value), number + unit)
  for (const signed of [true,false]) for (const space of [true,false]) {
    const prefix = signed && value > 0 ? '+' : ''
    assert.equal(ms(value,{signed,space}), prefix + number + (space ? ' ' : '') + unit)
    assert.equal(ms(value,{long:true,signed,space}), prefix + long)
  }
}
assert.equal(ms(1000,{signed:true}), '+1s')
assert.equal(ms(-1000,{space:true}), '-1 s')
assert.equal(ms('3m',{space:true,signed:true}),180000)
assert.throws(() => ms(Infinity,{space:true,signed:true}))
