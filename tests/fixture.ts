export const boundary = { type: 'system', subtype: 'compact_boundary' }
export const tool = (id: string, name = 'Read', offset = 1) => ({
  type: 'tool_use',
  id,
  name,
  input: { file_path: './src\\x.ts', offset },
})
export const assistant = (...content: unknown[]) => ({
  type: 'assistant',
  message: { content },
})
export const result = (id: string, content: unknown, is_error = false) => ({
  type: 'user',
  message: {
    content: [{ type: 'tool_result', tool_use_id: id, content, is_error }],
  },
})
export const read = (id: string, text: string, offset = 1) => [
  assistant(tool(id, 'Read', offset)),
  result(id, text),
]
export const lines = (...rows: unknown[]) =>
  rows.map((row) => JSON.stringify(row)).join('\n')
