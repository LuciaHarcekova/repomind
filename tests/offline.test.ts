import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { PersistentAdapter } from '../src/adapters/benchmark-adapter.ts'
import { checkPersistence } from '../src/offline.ts'

function fixture(mode: 'reuse' | 'rebuild' | 'stale' | 'error') {
  let root = ''
  let generation = 0
  let refreshed = false
  let disposed = false
  const adapter: PersistentAdapter = {
    id: 'test',
    async initialize(workspace) { root = workspace.root },
    async index() { generation++; return { version: '1' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    async indexedAt() { return String(generation) },
    async restart() {
      if (mode === 'error') throw new Error('restart failed')
      if (mode === 'rebuild') generation++
    },
    async refresh() {
      assert.ok(!readFileSync(join(root, 'packages/database/index.ts'), 'utf8').includes('import'))
      refreshed = true
    },
    async query() {
      const packages = ['@fixture/components']
      if (!refreshed || mode === 'stale') packages.push('@fixture/database')
      return { status: 'ok', packages, responseBytes: 10 }
    },
    async dispose() { disposed = true },
  }
  return { adapter, cleaned: () => disposed && !existsSync(root) }
}

for (const mode of ['reuse', 'rebuild', 'stale'] as const) {
  test('persistence check distinguishes ' + mode, async () => {
    const { adapter, cleaned } = fixture(mode)
    const result = await checkPersistence(adapter, 0)
    assert.equal(result.sameTimestamp, mode !== 'rebuild')
    assert.deepEqual(result.before, ['@fixture/components', '@fixture/database'])
    assert.deepEqual(result.after, ['@fixture/components'])
    assert.ok(result.reopened && 'exact' in result.reopened && result.reopened.exact)
    assert.ok('exact' in result.updated)
    assert.equal(result.updated.exact, mode !== 'stale')
    assert.ok(cleaned())
  })
}

test('restart failure releases the session and workspace', async () => {
  const { adapter, cleaned } = fixture('error')
  await assert.rejects(checkPersistence(adapter, 0), /restart failed/)
  assert.ok(cleaned())
})
