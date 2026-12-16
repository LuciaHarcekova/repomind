import assert from 'node:assert/strict'
import { test } from 'node:test'
import { benchmarkSupport, profiles, requirements, type BenchmarkId } from '../src/benchmark-capabilities.ts'

const ids = Object.keys(requirements) as BenchmarkId[]
const memory = profiles['codebase-memory']
const impact = profiles['codebase-index']

test('all 25 probes have requirements and both primary modes can attempt them', () => {
  assert.deepEqual(ids, Array.from({ length: 25 }, (_, i) => 'B' + String(i + 1).padStart(2, '0')))
  for (const id of ids) {
    assert.equal(benchmarkSupport(id, {}).status, 'unsupported')
    for (const profile of [impact, memory]) assert.deepEqual(benchmarkSupport(id, profile).missing, [])
  }
})

test('indirect evidence stays partial and a measured mismatch remains eligible', () => {
  assert.equal(benchmarkSupport('B07', memory).status, 'supported')
  assert.equal(benchmarkSupport('B07', impact).status, 'partial')
  assert.equal(benchmarkSupport('B09', impact).status, 'supported')
  assert.equal(benchmarkSupport('B10', memory).status, 'partial')
  assert.deepEqual(benchmarkSupport('B10', memory).evidence, ['changed-paths', 'derived-apps'])
})

test('calls provide diagnostic evidence only for importer-based probes', () => {
  const calls = profiles['codebase-memory-calls']
  assert.deepEqual(ids.filter(id => benchmarkSupport(id, calls).status === 'partial'),
    ['B14', 'B15', 'B16', 'B17', 'B18', 'B19'])
  assert.equal(benchmarkSupport('B01', calls).status, 'unsupported')
})

test('missing prerequisites override partial evidence and preserve runtime reasons', () => {
  const noSymbol = benchmarkSupport('B20', { dependencies: 'impact' })
  assert.equal(noSymbol.status, 'unsupported')
  assert.deepEqual(noSymbol.missing, ['symbol'])
  const unavailable = benchmarkSupport('B18', memory, {
    'direct-importers': { status: 'unsupported', reason: 'Missing query_graph schema' },
  })
  assert.equal(unavailable.status, 'unsupported')
  assert.deepEqual(unavailable.reasons, ['Missing query_graph schema'])
})

test('CLI snapshots support explicit offline rescans without persistent or live indexing', () => {
  const snapshot = profiles['dependency-cruiser']
  for (const id of ['B02', 'B14', 'B15', 'B16', 'B17', 'B18'] as const)
    assert.equal(benchmarkSupport(id, snapshot).status, 'unsupported')
  assert.equal(benchmarkSupport('B19', snapshot).status, 'supported')
})
