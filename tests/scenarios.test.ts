import assert from 'node:assert/strict'
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { scenarios, withScenario, type ScenarioId } from '../benchmarks/correctness/scenarios.ts'
import { groundTruth } from '../src/ground-truth.ts'

const shared = ['@fixture/components', '@fixture/database']
const expected: Record<ScenarioId, string[]> = {
  E01: ['@fixture/desktop'], E02: shared, E03: shared, E04: shared, E05: shared, E11: [], E12: [],
}

for (const id of Object.keys(scenarios) as ScenarioId[]) {
  test(id + ' ' + scenarios[id].name, async () => {
    const temp = await withScenario(id, async ({ root, cacheDir }) => {
      if (id === 'E05') {
        for (const pkg of ['components', 'database', 'shared']) {
          assert.equal(realpathSync(join(root, 'node_modules/@fixture', pkg)), join(root, 'packages', pkg))
        }
      } else {
        assert.ok(!existsSync(join(root, 'node_modules')))
      }
      const graph = groundTruth(root)
      assert.deepEqual(graph.unresolved, [])
      assert.deepEqual(graph.reverse[scenarios[id].target], expected[id])
      return cacheDir
    })
    assert.ok(!existsSync(temp))
  })
}
