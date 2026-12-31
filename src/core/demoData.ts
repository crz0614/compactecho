import { parseSession } from './parser'
// ASCII snippets keep the target UTF-8 byte sizes reproducible.
function fixture(seed: string, size: number) {
  let text = ''
  for (let n = 1; ; n++) {
    const line = seed.replaceAll('$', String(n)) + '\n'
    if (text.length + line.length > size) return text.padEnd(size)
    text += line
  }
}
export function demoJsonl() {
  const session = 'src/auth/session.ts',
    schema = 'src/db/schema.sql',
    pkg = 'package.json',
    routes = 'src/api/routes.ts',
    docs = 'docs/architecture.md',
    test = 'src/tests/auth.test.ts'
  const files: Record<string, string> = {
    [session]: fixture(
      'export function validateScope$(token: string) { return verify(token, secret) }',
      14200,
    ),
    [schema]: fixture(
      'CREATE INDEX IF NOT EXISTS session_expiry_$ ON sessions(expires_at) WHERE tenant_id = $;',
      11800,
    ),
    [pkg]: JSON.stringify({
      name: 'orchard',
      private: true,
      scripts: { test: 'vitest run' },
      workspaces: Array.from(
        { length: 148 },
        (_, i) => 'packages/feature-' + i,
      ),
    }).padEnd(3400),
    [routes]: fixture(
      'router.get("/account/$", requireSession, account.show)',
      6200,
    ),
    [docs]: fixture(
      '## Authentication policy $\nThe gateway checks the session before dispatch.',
      8600,
    ),
    [test]: fixture(
      'it("rejects expired sessions for tenant $", () => expect(validate(expired)).toBe(false))',
      7400,
    ),
  }
  const reads: Record<number, string> = {
    2: session,
    5: schema,
    8: pkg,
    10: routes,
    12: docs,
    15: session,
    16: schema,
    17: routes,
    18: pkg,
    29: session,
    31: docs,
    33: test,
  }
  const lines: string[] = []
  let time = Date.UTC(2026, 2, 9, 13)
  function emit(record: object) {
    lines.push(
      JSON.stringify({
        ...record,
        timestamp: new Date((time += 17000)).toISOString(),
      }),
    )
  }
  emit({
    type: 'user',
    message: {
      content: 'Debug stale authentication and add a regression test.',
    },
  })
  for (let n = 1; n <= 38; n++) {
    if (n === 15 || n === 29) {
      emit({
        type: 'system',
        subtype: 'compact_boundary',
        compactMetadata: { trigger: 'auto' },
      })
      emit({
        type: 'user',
        isCompactSummary: true,
        message: {
          content:
            n === 15
              ? 'The account route now verifies the session. Check the expiry index.'
              : 'Confirm the gateway policy and test expired tokens.',
        },
      })
    }
    if (n === 22) lines.push('{"telemetry":')
    const path = reads[n],
      id = 'tool-' + n
    const name = path ? 'Read' : n === 13 ? 'Edit' : n % 3 ? 'Bash' : 'Grep'
    const input = path
      ? { file_path: path }
      : name === 'Edit'
        ? {
            file_path: routes,
            old_string: 'requireSession',
            new_string: 'verifySession',
          }
        : name === 'Grep'
          ? { pattern: 'verifySession' }
          : { command: n % 2 ? 'npm test' : 'git diff --stat' }
    emit({
      type: 'assistant',
      message: {
        id: 'msg-' + n,
        content: [{ type: 'tool_use', id, name, input }],
      },
    })
    if (name === 'Edit')
      files[routes] = files[routes].replace('requireSession', 'verifySession')
    const content =
      files[path] ??
      (name === 'Edit'
        ? 'Updated'
        : name === 'Grep'
          ? 'routes.ts:1: verifySession'
          : n % 2
            ? 'Tests passed'
            : '1 file changed')
    emit({
      type: 'user',
      message: { content: [{ type: 'tool_result', tool_use_id: id, content }] },
      toolUseResult: path
        ? {
            file: {
              filePath: path,
              content,
              startLine: 1,
              numLines:
                content.split('\n').length - Number(content.endsWith('\n')),
            },
          }
        : undefined,
    })
  }
  return lines.join('\n')
}
export const demoSession = () => parseSession(demoJsonl())
