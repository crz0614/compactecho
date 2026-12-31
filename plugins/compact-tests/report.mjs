const green = /^ +✓ ([^ >]+) > .+ (\d+(?:\.\d+)?)ms *$/
const passed = /^(\S+?\.py)::.+ PASSED +\[ *(\d{1,3})%\] *$/
const diagnostics = /\b(?:warn|\w*warnings?|errors?|stderr|skip(?:ped)?|todo|fail(?:ed|ing|ures?)?|xfail(?:ed)?|xpass(?:ed)?|benchmarks?|deprecated|deprecation|traceback|timeouts?|flaky|retries|retry|reruns?|interrupted|cancell?ed|truncated|deselected|timed out|killed|sigkill|sigterm|exit(?: code)?[ :=]+[1-9]\d*)\b/i
const maxBytes = 2 * 1024 * 1024

// Shared by the offline page, local search and the test runner.
export { diagnostics, maxBytes }
export function parseReport(log) {
  if (typeof log !== 'string' || log.length > maxBytes || new TextEncoder().encode(log).length > maxBytes ||
      /[\x1b\0\r⚠✗✘×❌]|警告|跳过|失败/.test(log)) return
  const lines = log.split('\n')
  if (lines.some(s => s.length > 4096)) return
  const summaries = [...log.matchAll(/^ +Tests +([1-9]\d*) passed \(\1\) *$|^=+ +([1-9]\d*) passed in \d+(?:\.\d+)?s(?: \(\d+:\d\d:\d\d\))? +=+ *$/gm)]
  if (summaries.length !== 1) return
  const [summary] = summaries
  const total = Number(summary[1] || summary[2])
  const vitest = !!summary[1]
  const rows = []
  let files, finished = false
  for (const [i, line] of lines.entries()) {
    if (line === summary[0]) { finished = true; continue }
    if (/^ +Test Files +/.test(line)) {
      const match = /^ +Test Files +([1-9]\d*) passed \(\1\) *$/.exec(line)
      if (!vitest || !match || files || finished) return
      files = Number(match[1])
      continue
    }
    const collected = /^(?:collecting \.\.\. )?collected (\d+) items?\b/.exec(line)
    if (!vitest && collected && Number(collected[1]) !== total) return
    const row = (vitest ? green : passed).exec(line)
    if (!row) {
      if (diagnostics.test(line) || /^ *(?:✓|Tests +\d)| PASSED +\[|^=+ +\d+ passed\b/.test(line)) return
      continue
    }
    if (finished || files) return
    if (!vitest && Number(row[2]) !== Math.floor(100 * (rows.length + 1) / total)) return
    const id = vitest ? line.replace(/ +[0-9.]+ms *$/, '').replace(/^ +✓ /, '') : line.slice(0, line.lastIndexOf(' PASSED '))
    rows.push({ i, id, file: row[1], ms: vitest ? Number(row[2]) : 0 })
  }
  if (rows.length !== total) return
  if (files && files !== new Set(rows.map(r => r.file)).size) return

  return { lines, rows, summary: summary[0], vitest }
}
