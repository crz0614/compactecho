import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const { needsDetails } = await import(pathToFileURL(resolve('plugins/compact-tests/compact-tests.mjs')).href)
for (const argv of [
  ['pytest', '--deselect', 'tests/slow.py'],
  ['python3', '-m', 'pytest', '-v', '--deselect=tests/legacy/'],
  ['vitest', 'run', '--changed'],
  ['vitest', 'run', '--changed=HEAD~1'],
  ['vitest', 'run', '--shard', '1/3'],
  ['npm', 'test', '--', '--shard=2/3'],
  ['pnpm', 'run', 'test', '--changed', 'main'],
  ['pytest', '-k', 'name'],
  ['pytest', '--last-failed'],
  ['vitest', 'run', '--testNamePattern=total']
]) assert.equal(needsDetails(argv), true, JSON.stringify(argv))
for (const argv of [
  ['python3', '-m', 'pytest', '-v'],
  ['pytest', '--deselected'],
  ['pytest', 'tests/--deselect=foo.py'],
  ['vitest', 'run', '--changedSince=main'],
  ['vitest', 'run', '--shards=2'],
  ['npm', 'test', '--', '--reporter=verbose'],
  ['vitest', 'run', 'tests/--changed.test.ts']
]) assert.equal(needsDetails(argv), false, JSON.stringify(argv))
