import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withScenario, scenarios } from '../../benchmarks/correctness/scenarios.ts'
import { withAdapter } from '../../src/adapters/benchmark-adapter.ts'
import { codebaseIndex } from '../../src/adapters/codebase-index.ts'
import { codebaseMemory } from '../../src/adapters/codebase-memory.ts'

for (const id of ['E04', 'E05'] as const) {
  test(scenarios[id].name, async t => {
    for (const adapter of [codebaseIndex(), codebaseMemory(), codebaseMemory('CALLS')]) {
      await withScenario(id, workspace => withAdapter(adapter, workspace, async session => {
        const { result } = await session.query({ kind: 'direct-importers', packageName: scenarios[id].target })
        t.diagnostic(id + ' ' + session.id + ' ' + JSON.stringify(result))
        assert.ok(result.status !== 'unsupported')
        // Pin observed behavior for these versions, including the missing import edges.
        const direct = session.id === 'codebase-memory'
        assert.equal(result.status, direct ? 'ok' : 'partial')
        assert.deepEqual(result.packages, direct ? [] : ['@fixture/components', '@fixture/database'])
      }))
    }
  })
}
