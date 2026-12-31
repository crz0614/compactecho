// Print a reviewed, project-local Codex hooks.json fragment. Never write settings or run the check.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const [project, target, check, ...extra] = process.argv.slice(2)
if (process.platform === 'win32' || !project || !target || !check?.trim() ||
    /[\r\n]/.test(check) || extra.length) {
  console.error('Usage on macOS/Linux: node config.mjs PROJECT SOURCE "TEST COMMAND"')
  process.exit(1)
}

const root = realpathSync(project)
const hook = fileURLToPath(new URL('./hook.mjs', import.meta.url))
const quote = arg => "'" + arg.replaceAll("'", "'\\''") + "'"
const command = [process.execPath, hook, root, target, check].map(quote).join(' ')
const handler = { type: 'command', command, timeout: 3, additionalContextLimit: 14000 }
console.log(JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [handler] }] } }, null, 2))
