import { parseReport } from './report.mjs'

// Only parse class separators before the first bracket. A parameter may itself
// contain "::", spaces, brackets or even the word PASSED.
const node = /^(?:[_\p{ID_Start}]\p{ID_Continue}*::)*([_\p{ID_Start}]\p{ID_Continue}*)(?:\[(.*)\])?$/u

export function pytestFields({ id, file }) {
  const match = node.exec(id.slice(file.length + 2))
  if (match) return { function: match[1], parameter: match[2] }
}

export function answer(log, query, field) {
  const { at, find } = query ?? {}
  if (!['function', 'parameter', 'id'].includes(field)) return
  if (at !== undefined) {
    if (find !== undefined || !Number.isSafeInteger(at) || at < 1) return
  } else if (typeof find !== 'string' || !find.trim() || /[\r\n]/.test(find)) return

  const report = parseReport(log)
  if (!report || report.vitest) return
  const values = []
  for (const [i, { file, id }] of report.rows.entries()) {
    if (at ? i + 1 !== at : !id.includes(find)) continue
    if (field === 'id') values.push(id)
    else {
      const value = pytestFields({ id, file })?.[field]
      if (value === undefined) return
      values.push(value)
    }
  }
  return values.length ? values.join('\n') + '\n' : ''
}
