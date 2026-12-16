import { profiles } from '../src/benchmark-capabilities.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { retrieval, scoreSource } from '../src/retrieval.ts'
import { codebaseIndex } from '../src/adapters/codebase-index.ts'

test('source scoring distinguishes a definition from its signature and unrelated snippets', () => {
  const file = 'packages/shared/index.ts'
  const code = 'function normalize() { return "é" }'
  const snippets = [{ file, code: 'function normalize()' }, { file: 'other.ts', code }]
  assert.equal(scoreSource(snippets, code).fullBody, false)
  const score = scoreSource([...snippets, { file, code }], code)
  assert.equal(score.matchingSnippets, 1)
  assert.equal(score.snippets, 3)
  assert.equal(score.sourceBytes, Buffer.byteLength(snippets[0].code + code + code))
})

test('retrieval checks all nine cases and detects extra applications', async () => {
  let root = ''
  let lookups = 0
  const adapter: ReturnType<typeof codebaseIndex> = {
    ...codebaseIndex(),
    async initialize(workspace) { root = workspace.root },
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'partial', reason: 'estimate', evidence: 'impact' } } },
    async retrieve(name, args) {
      const file = 'packages/shared/index.ts'
      let data: Record<string, unknown>
      if (name === 'find_symbol') {
        if (args.name === 'normalize') lookups++
        data = { symbols: [{ path: args.name === 'normalize' ? file : 'packages/components/index.ts' }] }
      } else if (name === 'search_code') {
        data = { results: [{ path: file, snippet: readFileSync(join(root, file), 'utf8') }] }
      } else if (name === 'impact_of') {
        data = { nodes: [
          { path: file, distance: 2 },
          { path: 'packages/components/index.ts', distance: 1 },
          { path: 'packages/database/index.ts', distance: 1 },
        ] }
      } else {
        data = { changed_files: ['packages/database/index.ts'], affected_files: [
          { path: 'apps/desktop/index.ts' }, { path: 'apps/web/index.ts' },
        ] }
      }
      return { data, responseBytes: 120 }
    },
  }
  const { results } = await retrieval({ kind: 'impact', adapter, profile: profiles['codebase-index'] })
  assert.equal(lookups, 4)
  assert.deepEqual(results.map(r => r.test), ['B05','B06','B07','B08','B09','B10','B11','B12','B13'])
  for (const r of results) {
    if (r.test === 'B09') assert.deepEqual(r.score?.extra, ['apps/web/index.ts'])
    else if (r.test === 'B10') assert.deepEqual(r.score?.extra, ['web'])
    else if ('fullBody' in r) assert.ok(r.fullBody)
    else if (r.test === 'B12') assert.equal(r.repeats?.length, 3)
    else assert.ok(r.score?.exact)
  }
})
