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
  })), 'E02')
  assert.ok('results' in run)
  const row = run.results[0]
  assert.equal(calls, 3)
  assert.equal(row.status, 'failed')
  assert.deepEqual(row.accuracy.exact, { count: 3, mean: 2/3 })
  assert.deepEqual(row.accuracy.f1, { count: 3, mean: 2.5/3 })
  assert.equal(row.diagnostic.f1.count, 0)
  assert.ok(row.medianMs !== null)
  const second = row.attempts[1]
  assert.ok('missing' in second)
  assert.deepEqual(second.missing, ['@fixture/database'])
  assert.deepEqual(second.extra, ['extra'])
})

test('errors and unsupported queries stay separate from partial matches', async () => {
  for (const status of ['error', 'unsupported', 'partial'] as const) {
    const run = await benchmark(adapter(async () => {
      if (status === 'error') throw new Error('test failure')
      if (status === 'unsupported') return { status, reason: 'test' }
      return { status, reason: 'truncated', packages: ['@fixture/desktop'], responseBytes: 5 }
    }), 'E01')
    assert.ok('results' in run)
    const row = run.results[0]
    assert.equal(row.status, status)
    assert.equal(row.accuracy.exact.count, 0)
    assert.equal(row.diagnostic.exact.count, status === 'partial' ? 3 : 0)
    assert.equal(row.attempts.length, 3)
    if (status !== 'partial') assert.equal(row.medianMs, null)
  }
})

test('identical inputs have stable hashes and disposable workspaces', async () => {
  let root = ''
  const tool = adapter(async () => ({
    status: 'ok', packages: ['@fixture/components', '@fixture/database'], responseBytes: 1,
  }))
  tool.initialize = async workspace => { root = workspace.root }
  const first = await benchmark(tool, 'E02')
  assert.ok('results' in first)
  assert.equal(first.results[0].status, 'passed')
  assert.ok(root && !existsSync(root))
  const second = await benchmark(tool, 'E02')
  assert.ok('results' in second)
  assert.equal(first.fixtureSha256, second.fixtureSha256)
  const original = await benchmark(tool, 'E04')
  assert.ok('results' in original)
  assert.notEqual(original.fixtureSha256, first.fixtureSha256)
})

test('a commented import leaves an empty reference with undefined ratios', async () => {
  const run = await benchmark(adapter(async () => ({
    status: 'ok', packages: [], responseBytes: 2,
  })), 'E12')
  assert.ok('results' in run)
  const row = run.results[0]
  assert.deepEqual(row.expected, [])
  assert.deepEqual(row.accuracy.f1, { mean: null, count: 0 })
  assert.deepEqual(row.accuracy.exact, { mean: 1, count: 3 })
})
