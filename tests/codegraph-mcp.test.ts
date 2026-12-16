import assert from 'node:assert/strict'
import test from 'node:test'
import { parseDependents } from '../src/adapters/codegraph-mcp.ts'

test('CodeGraph reads only complete summaries for the requested file', () => {
  const parse = (summary: string) => parseDependents('**a.ts** — ' + summary, 'a.ts')
  assert.deepEqual(parse('used by 2 files: b.ts, c.ts'), ['b.ts', 'c.ts'])
  assert.deepEqual(parse('no other indexed file depends on it'), [])
  assert.throws(() => parse('used by 3 files: b.ts, c.ts'), /Truncated/)
  assert.throws(() => parse('used by 2 files: b.ts, +1 more'), /Truncated/)
  assert.throws(() => parseDependents('**b.ts** — used by 1 file: c.ts', 'a.ts'), /Invalid/)
})
