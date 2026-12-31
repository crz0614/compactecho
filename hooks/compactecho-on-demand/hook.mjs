import { readFileSync } from 'node:fs'
import { context } from './route.mjs'

try {
  const result = context(JSON.parse(readFileSync(0, 'utf8')), ...process.argv.slice(2))
  if (result) process.stdout.write(result)
} catch { /* An unavailable or malformed event leaves the request unchanged. */ }
