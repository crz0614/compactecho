import { afterAll, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, statSync, rmSync, readdirSync, utimesSync, existsSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const dir = mkdtempSync(join(tmpdir(), 'ce-wrapper-'))
afterAll(()=>rmSync(dir,{recursive:true,force:true}))
const entry = join(process.cwd(), 'plugins/compact-tests/run.mjs')
const runner = join(dir,'pytest')
const log = Array.from({length:100},(_,i)=> 'test_orders.py::test_cart['+i+'] PASSED    ['+(i+1)+'%]').join('\n')+'\n==== 100 passed in 0.01s ====\n'
writeFileSync(runner, '#!/usr/bin/env node\n'+[
  "process.stdout.write(process.env.OVERSIZE ? 'L'.repeat(2097154) : process.env.FIXTURE)",
  "if(process.env.DIAG)process.stderr.write('diagnostic')",
  "if(process.argv.includes('a; echo danger'))process.stderr.write('argument preserved')",
  "process.exitCode = Number(process.env.STATUS || 0)",
].join('\n'),{mode:0o700})
function exec(env:Record<string,string>={}, args=[runner,'-v']){
  const command = args.includes('--') ? args : ['--', ...args]
  return spawnSync(process.execPath,[entry,...command],{cwd:dir,
    env:{PATH:process.env.PATH,TMPDIR:dir,FIXTURE:log,...env},encoding:'utf8',maxBuffer:3*1024*1024})
}
it('folds long successful output, preserves the full log privately and cleans it after a day',()=>{
 const result=exec()
 expect(result.status).toBe(0)
 expect(result.stdout).toContain('98 pass rows folded')
 const path=result.stdout.trim().split('Full test output: ')[1]
 expect(readFileSync(path,'utf8')).toBe(log)
 expect(statSync(path).mode & 0o777).toBe(0o600)
 utimesSync(path,1,1)
 const marker=join(dir,'compactecho-run-Abc123')
 symlinkSync(dir,marker)
 exec({COMPACTECHO_FULL:'1'})
 expect(existsSync(path)).toBe(false)
 expect(existsSync(marker)).toBe(true)
})
it('returns unmodified output and original status on error, warning, opt-out or excessive size',()=>{
 const before=readdirSync(dir)
 const small = Array.from({length:25}, (_,i) => 'test_x.py::test_x['+i+'] PASSED ['+4*(i+1)+'%]').join('\n')+'\n=== 25 passed in 0.01s ===\n'
 expect(exec({FIXTURE:small}).stdout).toBe(small)
 const fail=exec({STATUS:'7'})
 expect(fail.status).toBe(7)
 expect(fail.stdout).toBe(log)
 const warn=exec({DIAG:'1'})
 expect(warn.stdout).toBe(log)
 expect(warn.stderr).toBe('diagnostic')
 expect(exec({COMPACTECHO_FULL:'1'}).stdout).toBe(log)
 expect(exec({OVERSIZE:'1'}).stdout).toBe('L'.repeat(2097154))
 expect(exec({FIXTURE:'== 1 passed in 0.1s =='}).stdout).toBe('== 1 passed in 0.1s ==')
 expect(readdirSync(dir)).toEqual(before)
})
it('runs direct tests without shell evaluation',()=>{
 expect(exec({},['echo','foo']).status).toBe(2)
 expect(exec({},[runner,'a; echo danger']).stderr).toBe('argument preserved')
 expect(exec({},[join(dir,'missing','pytest')]).status).toBe(127)
})

it('leaves targeted requests untouched, with no recovery file needed', () => {
  const before = readdirSync(dir)
  for (const flag of ['-kcart','-mfast','test_x.py::test_id','--collect-only','--durations=5','--last-failed']) {
    const command = exec({},[runner,'-v',flag])
    expect(command.status).toBe(0)
    expect(command.stdout).toBe(log)
  }
  expect(readdirSync(dir)).toEqual(before)
})
it('does not hide a single unusual parameter in the middle of a consecutive run', () => {
  const id = 'test_cart[SKU-049-spring/blue]'
  const result = exec({FIXTURE:log.replace('test_cart[49]',id)})
  expect(result.stdout).toBe(log.replace('test_cart[49]',id))
  expect(result.stdout).not.toContain('step 1')
})

it('selects literal names or report positions without changing the suite or its backup',()=>{
  const raw=log.replace('test_cart[49]','test_cart[SKU-A.*$]').replace('test_cart[50]','test_cart[SKU-A.*$-2]')
  for(const [flag, value, matches] of [['--find','SKU-A.*$',2],['--at','50',1]] as const) {
    const result=exec({FIXTURE:raw},[flag,value,'--',runner,'-v'])
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('test_orders.py::test_cart[SKU-A.*$] PASSED    [50%]')
    expect(result.stdout.split(' PASSED ')).toHaveLength(matches+1)
    expect(result.stdout).toContain('100 passed in')
    expect(readFileSync(result.stdout.trim().split('Full test output: ')[1],'utf8')).toBe(raw)
  }
})
it('never filters an unsuccessful, noisy or unmatched lookup',()=>{
  const lookup=['--at','1','--',runner,'-v']
  for (const flag of [['--at','101'],['--find','NOT-IN-LOG'],['--find','test_cart']]) {
    expect(exec({},[...flag,'--',runner,'-v']).stdout).toBe(log)
  }
  expect(exec({STATUS:'8'},lookup).stdout).toBe(log)
  expect(exec({STATUS:'8'},lookup).status).toBe(8)
  expect(exec({DIAG:'1'},lookup).stdout).toBe(log)
  expect(exec({COMPACTECHO_FULL:'1'},lookup).stdout).toBe(log)
  for (const flag of [['--at','0'],['--at','-1'],['--at','3.5'],['--find',''],['--find','a\nb']])
    expect(exec({},[...flag,'--',runner]).status).toBe(2)
})
it('uses printed order for Vitest queries and keeps slow rows with their original timing',()=>{
  const rows=Array.from({length:120},(_,i)=>' ✓ tests/checkout.test.ts > suite '+(i%2)+' > case '+i+' '+(i===57?125:2)+'ms')
  const raw=[...rows,' Test Files  1 passed (1)',' Tests  120 passed (120)'].join('\n')
  const out=exec({FIXTURE:raw},['--at','3','--',runner,'-v']).stdout
  expect(out).toContain('[CompactEcho]')
  expect(out).toContain(rows[2])
  expect(out).toContain(rows[57])
  expect(out).not.toContain(rows[3])
})
it('queries the same saved log offline with no repeat test command or new backup',()=>{
  const saved=exec().stdout.trim().split('Full test output: ')[1]
  const before=readdirSync(dir)
  const local=(...args:string[])=>spawnSync(process.execPath,[entry,...args],{
    cwd:dir,env:{PATH:'',TMPDIR:dir},encoding:'utf8',
  })
  const lookup=local('--find','test_cart[49]','--log',saved)
  expect(lookup.status).toBe(0)
  expect(lookup.stdout).toBe(log.split('\n')[49]+'\n==== 100 passed in 0.01s ====\n')
  expect(local('--at','50','--log',saved).stdout).toBe(lookup.stdout)
  expect(local('--find','a|b','--log',saved).status).toBe(1)
  expect(local('--at','1','--log',runner).status).toBe(2)
  expect(local('--at','1','--log',dir).status).toBe(2)
  expect(local('--at','1','--log',saved,'--',runner).status).toBe(2)
  expect(local('--at','1','--log',join(dir,'missing')).status).toBe(2)
  expect(readdirSync(dir)).toEqual(before)
  expect(readFileSync(saved,'utf8')).toBe(log)
})
