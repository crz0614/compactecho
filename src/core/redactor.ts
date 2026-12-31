import { normalizePath } from './parser'
import { sha256 } from './sha256'
export function redactHomePath(path: string) {
  return normalizePath(path)
    .replace(/^(?:[a-z]:)?\/(?:users|home)\/[^/]+/i, '~')
    .replace(
      /^(?:~\/|\/)?(?:projects|repos|code|workspace|dev|github)\/[^/]+\//i,
      '<repo>/',
    )
}
export function anonymizePathForShare(path: string) {
  const parts = normalizePath(path).split('/').filter(Boolean)
  const ext = parts.at(-1)?.match(/\.\w{1,10}$/)?.[0] ?? ''
  return parts
    .map((p, i) =>
      i === parts.length - 1
        ? 'file-' + sha256(path).slice(0, 8) + ext
        : i === 0 && ['src', 'docs', 'tests'].includes(p)
          ? p
          : 'mod-' + sha256(parts.slice(0, i + 1).join('/')).slice(0, 4),
    )
    .join('/')
}
