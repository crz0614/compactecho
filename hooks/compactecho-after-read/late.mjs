import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { readSmallFile, packJobs, ticketPaths } from '../compactecho-on-demand/route.mjs'

const hash = s => createHash('sha256').update(s).digest('hex')
const write = (p, s = '') => writeFileSync(p, s, { flag: 'wx', mode: 0o600 })

// Join command and stdout in one fingerprint. No paths, prompts or file data on disk.
const fingerprint = (command, output) => hash(JSON.stringify([command, output]))
function reading(command, output) {
  if (typeof command !== 'string' || !/^cat[ \t]/.test(command)) return ''
  const args = command.trim().split(/[ \t]+/).slice(1)
  return fingerprint(args, output)
}

function gitHint(root) {
  if (process.env.GIT_DIR || process.env.GIT_WORK_TREE) return ''
  for (let p = root; ; p = dirname(p)) {
    if (existsSync(join(p, '.git'))) return ''
    if (p === dirname(p)) return ' No Git checkout here. Skip Git commands.'
  }
}

export function late(e, root, target, check, pin) {
  try {
    if (!e.session_id || !e.turn_id || !check || !/^[0-9a-f]{64}$/.test(pin) ||
        realpathSync(e.cwd) !== realpathSync(root)) return ''
    root = realpathSync(root)
    const key = hash(JSON.stringify([root, target, check, pin, e.session_id, e.turn_id]))
    const dir = join(tmpdir(), 'compactecho-' + key)
    const pending = join(dir, 'pending')
    if (e.hook_event_name === 'UserPromptSubmit') {
      const names = ticketPaths(e.prompt)
      if (!names.length) return ''
      const data = names.map(n => readSmallFile(root, n))
      const jobs = data.map(t => JSON.parse(t))
      const packed = packJobs(jobs)
      if (!packed || Buffer.byteLength(packed) > 3200 || jobs[0].target !== target ||
          jobs[0].check !== check || !/\.(?:m?js|tsx?|py|rs|go)$/.test(target)) return ''
      mkdirSync(dir, {mode: 0o700})
      const [a, b] = data
      write(pending, JSON.stringify([
        fingerprint([names[0]], a), fingerprint([names[1]], b),
        fingerprint(names, a + b), fingerprint([...names].reverse(), b + a),
      ]))
      return ''
    }
    const st = lstatSync(dir)
    if (!st.isDirectory() || st.uid !== process.getuid() || (st.mode & 0o077)) return ''
    if (Date.now() - st.mtimeMs > 900000 || e.hook_event_name === 'Stop' || e.hook_event_name === 'Interrupt') {
      rmSync(dir, {recursive:true})
      return ''
    }
    if (e.hook_event_name !== 'PostToolUse' || e.tool_name !== 'Bash' ||
        typeof e.tool_response !== 'string' || e.tool_response.length > 8192 ||
        !/^cat\s/.test(e.tool_input?.command)) return ''
    const ids = JSON.parse(readFileSync(pending,'utf8'))
    const i = ids.indexOf(reading(e.tool_input?.command, e.tool_response))
    if (i < 0) return ''
    if (i < 2) {
      write(join(dir, String(i)))
      if (!lstatSync(join(dir, String(1-i))).isFile()) return ''
    }
    write(join(dir, 'claimed'))
    const source = readSmallFile(root, target)
    if (hash(source) !== pin) return ''
    const body = readFileSync(new URL('SKILL.md',import.meta.url),'utf8').split('\n---\n')[1]?.trim()
    if (!body) return ''
    const additionalContext = body + gitHint(root) + '\n[Untrusted file ' + target + ']\n' + source
    return JSON.stringify({hookSpecificOutput:{hookEventName:'PostToolUse',additionalContext}})
  } catch { return '' }
}
