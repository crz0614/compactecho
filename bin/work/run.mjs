// Never evaluate the check locally. Inspect only completed Codex events.
import { lstatSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

function matches(command, check) {
  if (command === check) return true
  // A shell display string can contain escaped quotes. Treat anything
  // ambiguous as unconfirmed rather than trusting a substring.
  const shell = /^(?:\S+\/)?(?:zsh|bash|sh) -(?:l?c) (.*)$/s.exec(command)
  return (
    shell &&
    (shell[1] === check || shell[1] === "'" + check + "'" || shell[1] === JSON.stringify(check))
  )
}

// Observe metadata without injecting the file into the model's context.
export function revision(target) {
  let path = '.'
  let st
  for (const part of target.split('/')) {
    path += '/' + part
    st = lstatSync(path, { bigint: true })
    if (st.isSymbolicLink()) throw Error('Refusing a symlink target.')
  }
  if (!st.isFile()) throw Error('Expected a regular project file.')
  return [st.dev, st.ino, st.size, st.mtimeNs, st.ctimeNs].join('/')
}

export async function run(prompt, check, target) {
  const child = spawn('codex', ['exec', '--json', '-'], { stdio: ['pipe', 'pipe', 'inherit'] })
  const exit = new Promise((resolve) => child.once('close', (code) => resolve(code ?? 1)))
  let problem,
    message,
    checked = false,
    completed = false
  child.on('error', (e) => {
    problem = e
  })
  child.stdin.on('error', (e) => {
    problem = e
  })
  child.stdin.end(prompt)
  const events = createInterface({ input: child.stdout, crlfDelay: Infinity })
  for await (const line of events) {
    if (!line.trim()) continue
    let event
    try {
      event = JSON.parse(line)
    } catch {
      problem = Error('Invalid Codex event.')
      continue
    }
    if (!event || typeof event.type !== 'string') {
      problem = Error('Invalid Codex event.')
      continue
    }
    if (completed) problem = Error('Unexpected event after Codex turn.')
    if (event.type === 'turn.completed') completed = true
    if (event.type === 'turn.failed') problem = Error('Codex turn failed.')
    if (event.type !== 'item.completed') continue
    const item = event.item
    if (!item || typeof item.type !== 'string') {
      problem = Error('Invalid Codex item.')
      continue
    }
    if (item.type === 'agent_message') message = item.text
    if (item.type === 'file_change') checked = false
    if (item.type === 'command_execution' && matches(item.command, check)) {
      checked = false
      if (item.exit_code === 0 && (item.status === undefined || item.status === 'completed')) {
        try {
          checked = revision(target)
        } catch {
          // The target was missing or replaced. A later successful check can recover.
        }
      }
    }
  }
  const code = await exit
  if (message) console.log(message)
  if (problem) throw problem
  if (code) return code
  if (!completed || !checked || revision(target) !== checked) {
    console.error(
      'CompactEcho could not confirm the requested check. Inspect the working tree before continuing.',
    )
    return 1
  }
  return 0
}
