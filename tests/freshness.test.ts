import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { StaleIndexError, type BenchmarkAdapter } from '../src/adapters/benchmark-adapter.ts'
import { freshness, poll } from '../src/freshness.ts'

const fast = { intervalMs: 1, timeoutMs: 200, targetMs: 150 }
const answer = (packages: string[]) => ({
  result: { status: 'ok', evidence: 'imports', packages, responseBytes: 2 },
} as const)

test('a stale warning interrupts confirmation and never counts as recovery', async () => {
  let calls = 0
  const edit = await poll(async () => {
    if (++calls === 2) throw new StaleIndexError('stale')
    return answer([])
  }, [], { ...fast, targetMs: 0 })
  assert.equal(edit.status, 'slow')
  assert.equal(edit.samples.length, 4)
  assert.equal(edit.samples[1].status, 'stale')
  assert.equal(edit.recoveryMs, edit.samples[2].elapsedMs)
})

test('unsupported operations and errors are distinct from stale answers', async () => {
  const unsupported = await poll(async () => ({
    result: { status: 'unsupported', reason: 'missing' },
  }), [], fast)
  assert.equal(unsupported.status, 'unsupported')
  const failed = await poll(async () => { throw new Error('closed') }, [], { ...fast, timeoutMs: 20 })
  assert.equal(failed.status, 'error')
})

function fake(mode: 'live' | 'cached' | 'wrong'): BenchmarkAdapter {
  let file = ''
  let cached = ''
  return {
    id: 'test',
    async initialize({ root }) { file = join(root, 'packages/database/index.ts') },
    async index() {
      cached = readFileSync(file, 'utf8')
      return { version: 'test' }
    },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    async query() {
      const current = mode === 'cached' ? cached : readFileSync(file, 'utf8')
      const packages = ['@fixture/components']
      if (current.includes('@fixture/shared')) packages.push('@fixture/database')
      return answer(mode === 'wrong' ? [] : packages).result
    },
    async dispose() {},
  }
}

test('live answers agree with clean indexes after both edits', async () => {
  const run = await freshness(() => fake('live'), fast)
  assert.equal(run.edits?.removal.status, 'on-time')
  assert.equal(run.edits?.restoration.status, 'on-time')
  assert.deepEqual(run.matchesClean, { baseline: true, removal: true, restoration: true })
})

test('unchanged cache cannot earn credit for restoration', async () => {
  const run = await freshness(() => fake('cached'), { ...fast, timeoutMs: 40 })
  assert.equal(run.edits?.removal.status, 'timeout')
  assert.equal(run.matchesClean.removal, false)
  assert.equal(run.edits?.restoration.status, 'unscored')
  assert.equal(run.edits?.restoration.recoveryMs, null)
})

test('a baseline mismatch prevents freshness scoring', async () => {
  const run = await freshness(() => fake('wrong'), fast)
  assert.equal(run.edits, null)
  assert.equal(run.matchesClean.removal, null)
})
