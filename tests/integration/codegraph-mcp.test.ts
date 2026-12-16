import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { withScenario } from '../../benchmarks/correctness/scenarios.ts'
import { withAdapter } from '../../src/adapters/benchmark-adapter.ts'
import { codeGraphMcp } from '../../src/adapters/codegraph-mcp.ts'
import { observe, poll, task } from '../../src/freshness.ts'

for (const watch of [true, false]) {
  test('CodeGraph MCP edit with watch=' + watch, async t => {
    await withScenario('E04', async workspace => {
      const adapter = codeGraphMcp(watch)
      await withAdapter(adapter, workspace, async session => {
        const query = () => session.query(task)
        const before = await observe(query, ['@fixture/components', '@fixture/database'])
        assert.ok('exact' in before && before.exact)
        await sleep(500)
        writeFileSync(join(workspace.root, 'packages/database/index.ts'), "export function readLabel() { return 'Desktop' }\n")
        await sleep(2000)
        const after = await observe(query, ['@fixture/components'])
        t.diagnostic(JSON.stringify(after))
        if (watch) {
          assert.ok((await poll(query, ['@fixture/components'])).recoveryMs !== null)
        } else {
          await adapter.refresh()
          const refreshed = await observe(query, ['@fixture/components'])
          t.diagnostic(JSON.stringify(refreshed))
          assert.ok('exact' in refreshed && refreshed.exact)
        }
      })
    })
  })
}
