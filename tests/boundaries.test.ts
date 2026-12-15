import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { preparePair } from '../src/boundaries.ts'

test('boundary fixture resolves imports across two Git roots and ignores only the synthetic exclusion', async () => {
  await withScenario('E05', async workspace => {
    const neighbor = preparePair(workspace)
    const cwd = workspace.root
    for (const root of [cwd, neighbor.root]) {
      assert.equal(execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8' }).trim(), root)
    }
    const ignored = execFileSync('git', ['check-ignore', 'apps/desktop/ignored.ts', 'apps/desktop/public.ts'], { cwd, encoding: 'utf8' })
    assert.equal(ignored.trim(), 'apps/desktop/ignored.ts')
    execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--noEmit'], { cwd })
  })
})
