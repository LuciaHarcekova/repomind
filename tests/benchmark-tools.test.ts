import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import type { BenchmarkAdapter } from '../src/adapters/benchmark-adapter.ts'
import { benchmark } from '../src/benchmark-tools.ts'

function adapter(query: BenchmarkAdapter['query']): BenchmarkAdapter {
  return {
    id: 'test',
    async initialize() {},
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    query,
    async dispose() {},
  }
}

test('three attempts required, missing and extra packages retained', async () => {
  let calls = 0
  const run = await benchmark(adapter(async () => ({
    status: 'ok', responseBytes: 10,
    packages: ['@fixture/components', ++calls === 2 ? 'extra' : '@fixture/database'],
  })), 'no-call')
  assert.ok('results' in run)
  const row = run.results[0]
  assert.equal(calls, 3)
  assert.equal(row.status, 'failed')
  assert.ok(row.medianMs !== null)
  const second = row.attempts[1]
  assert.ok('missing' in second)
  assert.deepEqual(second.missing, ['@fixture/database'])
  assert.deepEqual(second.extra, ['extra'])
})

test('errors and unsupported queries stay separate from partial matches', async () => {
  const run = await benchmark(adapter(async task => {
    if (task.packageName.endsWith('/shared')) throw new Error('test failure')
    if (task.packageName.endsWith('/components')) return { status: 'unsupported', reason: 'test' }
    return { status: 'partial', reason: 'calls', packages: ['@fixture/desktop'], responseBytes: 5 }
  }), 'original')
  assert.ok('results' in run)
  assert.deepEqual(run.results.map(r => r.status), ['error', 'unsupported', 'partial'])
  assert.equal(run.results[0].medianMs, null)
  assert.equal(run.results[1].medianMs, null)
  assert.equal(run.results[2].attempts.length, 3)
})

test('identical inputs have stable hashes and disposable workspaces', async () => {
  let root = ''
  const tool = adapter(async () => ({
    status: 'ok', packages: ['@fixture/components', '@fixture/database'], responseBytes: 1,
  }))
  tool.initialize = async workspace => { root = workspace.root }
  const first = await benchmark(tool, 'no-call')
  assert.ok('results' in first)
  assert.equal(first.results[0].status, 'passed')
  assert.ok(root && !existsSync(root))
  const second = await benchmark(tool, 'no-call')
  assert.ok('results' in second)
  assert.equal(first.fixtureSha256, second.fixtureSha256)
  const original = await benchmark(tool, 'original')
  assert.ok('results' in original)
  assert.notEqual(original.fixtureSha256, first.fixtureSha256)
})
