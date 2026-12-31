// Preview only. The exact file version is part of the reviewed command.
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { readSmallFile } from '../compactecho-on-demand/route.mjs'

const [consent, project, target, check, ...extra] = process.argv.slice(2)
if (process.platform === 'win32' || consent !== '--allow-source' || !project ||
    !/^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:m?js|tsx?|py|rs|go)$/.test(target) ||
    !check?.trim() || /[\r\n]/.test(check) || extra.length) {
  console.error('Usage on macOS/Linux: node config.mjs --allow-source PROJECT SOURCE "TEST COMMAND"')
  process.exit(1)
}

const root = realpathSync(project)
const pin = createHash('sha256').update(readSmallFile(root, target)).digest('hex')
const hook = fileURLToPath(new URL('./hook.mjs', import.meta.url))
const quote = arg => "'" + arg.replaceAll("'", "'\\''") + "'"
const command = [process.execPath, hook, root, target, check, pin].map(quote).join(' ')
const handler = { type: 'command', command, timeout: 3 }
const group = { hooks: [handler] }
const hooks = {
  UserPromptSubmit: [group],
  PostToolUse: [{ matcher: '^Bash$', hooks: [{ ...handler, additionalContextLimit: 4096 }] }],
  Stop: [group],
  Interrupt: [group],
}
console.log(JSON.stringify({ hooks }, null, 2))
