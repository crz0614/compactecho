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
  return spawnSync(process.execPath,[entry,'--',...args],{cwd:dir,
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
