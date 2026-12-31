import { readFileSync } from 'node:fs'
import { late } from './late.mjs'

try {
  const result = late(JSON.parse(readFileSync(0, 'utf8')), ...process.argv.slice(2))
  if (result) process.stdout.write(result)
} catch { /* An unavailable or malformed event leaves the request unchanged. */ }
