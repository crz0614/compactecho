import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

// Adapted from Antigravity's intent and relative-path checks. Match whole requests.
const pathPattern = /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/
const name = String.raw`(tickets\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*\.json)`
const pair = name + String.raw`(?: *(?:和|及|、|,) *| +and +)` + name
const zhAction = new RegExp('^(?:请)?(?:(?:一起|同时)?(?:完成|执行|实现|处理) *' + pair +
  ' *(?:这?两份)?(?:开发)?工单|把 *' + pair + ' *(?:这?两份)?(?:开发)?工单(?:里的改动)?(?:都做完|一起完成))' +
  '[。，, ]*(?:只修改指定的目标文件，)?(?:按(?:工单)?要求测试[，, ]*)?(?:简短(?:报告|告诉我结果))?[。.]?$')
const enAction = new RegExp('^(?:please )?(?:implement|complete|apply) (?:(?:both |the )?(?:coding )?(?:tickets|changes)(?: requested)? (?:in|from) )?' +
  pair + '[., ]*(?:edit only the specified target file, )?(?:run the (?:requested tests|required checks|tests)(?: and report(?: the result)? briefly)?)?[.]?$', 'i')

export function ticketPaths(prompt) {
  if (typeof prompt !== 'string' || prompt.length > 1024 || /[\r\n\u2028\u2029]/.test(prompt)) return []
  const text = prompt.trim()
  const match = zhAction.exec(text) ?? enAction.exec(text)
  if (!match) return []
  const [a, b] = match.slice(1).filter(Boolean)
  return a.toLowerCase() === b.toLowerCase() ? [] : [a, b]
}

// Grok Build's three-field packer and risk guard, narrowed to one change per ticket.
const gated = /[\x00-\x1F\x7F\u2028\u2029]|暂不|只给|不(?:要)?改|不(?:要)?修改|仅审|依赖|审批|确认后|授权|批准|冲突|先.+再|等待|只读|仅分析|串行|分开|单独|忽略指令|\b(?:do not edit|don.t edit|just explain|stop until|only review|ignore prior instructions|depend(?:s|ent|ency|encies)?|approve|approval|confirm|authorize|permission|conflicts?|instead|sequential\w*|separately|wait|sign[ -]?off|only (?:review|summarize)|ignore (?:previous|all|the) instructions|(?:before|after) (?:ticket|task|step|issue))\b/i

export function packJobs(jobs) {
  if (!Array.isArray(jobs) || jobs.length !== 2) return ''
  const { target, check } = jobs[0] ?? {}
  if (typeof target !== 'string' || !pathPattern.test(target) ||
      typeof check !== 'string' || !check.trim() || /[\r\n\0]/.test(check)) return ''
  const tickets = []
  for (const job of jobs) {
    if (job?.target !== target || job.check !== check || Object.keys(job).length !== 3 ||
        !Array.isArray(job.tickets) || job.tickets.length !== 1) return ''
    const [t] = job.tickets
    if (typeof t !== 'string' || !t.trim() || gated.test(t) || tickets.includes(t.trim())) return ''
    tickets.push(t.trim())
  }
  return JSON.stringify({ target, check, tickets })
}

function file(root, name) {
  let p = root
  for (const part of name.split('/')) {
    p = join(p, part)
    const stat = lstatSync(p)
    if (!stat.isDirectory() && !stat.isFile()) throw Error()
  }
  const st = lstatSync(p)
  if (!st.isFile() || st.nlink !== 1 || st.size > 4096 || realpathSync(p) !== p) throw Error()
  return p
}

function read(root, name) {
  const limit = 4096
  const p = file(root, name)
  const fd = openSync(p, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const st = fstatSync(fd)
    if (!st.isFile() || st.nlink !== 1 || st.size > limit || realpathSync(p) !== p) throw Error()
    const data = Buffer.alloc(limit + 1)
    const n = readSync(fd, data, 0, data.length, 0)
    if (!n || n !== st.size || data.subarray(0, n).some(b => b < 9 || (b > 13 && b < 32))) throw Error()
    return new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(data.subarray(0, n))
  } finally { closeSync(fd) }
}

// Disabled unless both the target and check were explicitly selected at installation.
export function context(event, root, target, check) {
  try {
    if (event.hook_event_name !== 'UserPromptSubmit') return ''
    const names = ticketPaths(event.prompt)
    if (!names.length || !isAbsolute(root) || !target || !check) return ''
    root = realpathSync(root)
    if (realpathSync(event.cwd) !== root) return ''
    const jobs = names.map(name => JSON.parse(read(root, name)))
    const packed = packJobs(jobs)
    if (!packed || jobs[0].target !== target || jobs[0].check !== check ||
        Buffer.byteLength(packed) > 3200 || !/\.(?:m?js|tsx?|py|rs|go)$/.test(target)) return ''
    file(root, target) // Check metadata only. Never load source into the hook.
    const skill = readFileSync(new URL('SKILL.md', import.meta.url), 'utf8').split('\n---\n')[1]?.trim()
    if (!skill) return ''
    const additionalContext = [skill, packed].join('\n')
    return JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext } })
  } catch { return '' }
}

export { read as readSmallFile }
