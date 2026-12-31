#!/usr/bin/env node
// Only explicit jobs. Never install hooks, edit project rules, or execute a test string here.
import { run, revision } from './work/run.mjs'
import { readFileSync } from 'node:fs'
import { plan } from './work/plan.mjs'
import { attach, snapshot } from './work/context.mjs'

const help = `Usage: compactecho-work [--run] [--attach] JOB.json [MORE.json ...]
       compactecho-work [--run] [--attach] - < JOB.json [MORE.json ...]

Combine trusted JSON jobs with the same relative target and exact check.
Preserve ticket order (up to eight). Run from the project's root. Default: preview only.
--run     Send the brief to one local codex exec session using your settings.
--attach  Include the exact contents of the specified source file (max 8 KiB).
          This exposes the file in the preview or to the agent. No disk cache.`

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(help)
    return
  }
  const paths = args.filter((arg) => !['--run', '--attach'].includes(arg))
  if (
    !paths.length ||
    paths.length > 8 ||
    paths.filter((p) => p === '-').length > 1 ||
    paths.some((p) => p.startsWith('-') && p !== '-')
  )
    throw Error(help)
  const jobs = paths.map((path) => {
    const job = JSON.parse(readFileSync(path === '-' ? 0 : path, 'utf8'))
    if (!job || Object.keys(job).some((key) => !['target', 'tickets', 'check'].includes(key)))
      throw Error('Expected only target, tickets and check.')
    plan(job)
    return job
  })
  const { target, check } = jobs[0]
  if (jobs.some((j) => j.target !== target || j.check !== check))
    throw Error('Cannot combine jobs with different targets or checks.')
  const job = { target, check, tickets: jobs.flatMap((j) => j.tickets) }
  const brief = plan(job)
  if (args.includes('--run')) revision(target)
  const file = args.includes('--attach') ? snapshot(process.cwd(), job.target) : null
  const prompt = file ? attach(brief, file) : brief
  file?.verify()
  if (!args.includes('--run')) {
    process.stdout.write(prompt + '\n')
    return
  }
  process.exitCode = await run(prompt, check, target)
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof SyntaxError ? 'Invalid job JSON.' : error.message)
  process.exitCode = 2
})
