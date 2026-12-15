import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withAdapter, type BenchmarkAdapter } from '../src/adapters/benchmark-adapter.ts'

const task = { kind: 'direct-importers', packageName: '@fixture/shared' } as const
const workspace = { root: '/fixture', cacheDir: '/cache' }

function fake(overrides: Partial<BenchmarkAdapter> = {}): BenchmarkAdapter {
  return {
    id: 'test',
    async initialize(paths) { assert.deepEqual(paths, workspace) },
    async index() { return { version: '1' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    async query(input) {
      assert.deepEqual(input, task)
      return { status: 'ok', packages: ['@b/x', '@a/x', '@b/x'], responseBytes: 42 }
    },
    async dispose() {},
    ...overrides,
  }
}

test('adapter times startup and queries, preserves scopes and removes duplicates', async () => {
  let disposed = false
  await withAdapter(fake({ async dispose() { disposed = true } }), workspace, async session => {
    assert.equal(session.version, '1')
    assert.ok(session.readyMs >= 0)
    const { result, durationMs } = await session.query(task)
    assert.ok(durationMs !== null && durationMs >= 0)
    assert.deepEqual(result, { status: 'ok', evidence: 'imports', packages: ['@a/x', '@b/x'], responseBytes: 42 })
  })
  assert.ok(disposed)
})

test('unsupported tasks skip execution and partial coverage stays visible', async () => {
  for (const status of ['unsupported', 'partial'] as const) {
    const adapter = fake({
      async capabilities() {
        return { 'direct-importers': status === 'partial'
          ? { status, evidence: 'impact', reason: 'limited' }
          : { status, reason: 'limited' } }
      },
      async query() {
        assert.equal(status, 'partial')
        return { status: 'ok', packages: [], responseBytes: 2 }
      },
    })
    const { result, durationMs } = await withAdapter(adapter, workspace, s => s.query(task))
    assert.equal(durationMs === null, status === 'unsupported')
    assert.equal(result.status, status)
  }
})

test('empty answers remain valid', async () => {
  const adapter = fake({ async query() { return { status: 'ok', packages: [], responseBytes: 2 } } })
  const { result } = await withAdapter(adapter, workspace, s => s.query(task))
  assert.equal(result.status, 'ok')
})

test('failures propagate and release resources at every stage', async () => {
  for (const stage of ['initialize', 'index', 'capabilities', 'query']) {
    let disposed = false
    const adapter = fake({
      async [stage]() { throw new Error(stage) },
      async dispose() { disposed = true },
    })
    await assert.rejects(withAdapter(adapter, workspace, s => s.query(task)), { message: stage })
    assert.ok(disposed)
  }
})

test('truncated import responses retain the evidence and limitation', async () => {
  const adapter = fake({
    async query() {
      return { status: 'partial', reason: 'truncated', packages: ['a'], responseBytes: 4 }
    },
  })
  const { result } = await withAdapter(adapter, workspace, s => s.query(task))
  assert.equal(result.status, 'partial')
  assert.equal(result.evidence, 'imports')
  assert.equal(result.reason, 'truncated')
})
