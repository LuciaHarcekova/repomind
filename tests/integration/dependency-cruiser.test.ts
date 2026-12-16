import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { scenarios, withScenario, type ScenarioId } from '../../benchmarks/correctness/scenarios.ts'
import { withAdapter, type Workspace } from '../../src/adapters/benchmark-adapter.ts'
import { runJsonCli } from '../../src/clients/cli-client.ts'

import { groundTruth } from '../../src/ground-truth.ts'
import { dependencyCruiser } from '../../src/adapters/dependency-cruiser.ts'
import { cruiserTool } from '../../src/tool-config.ts'

const { command } = cruiserTool
const rule = 'desktop-database'
const desktop = 'apps/desktop/index.ts'
const database = 'packages/database/index.ts'
const expected = [
  [desktop, 'packages/components/index.ts'],
  [desktop, database],
  ['apps/web/index.ts', 'packages/components/index.ts'],
  ['packages/components/index.ts', 'packages/shared/index.ts'],
  [database, 'packages/shared/index.ts'],
]

async function scan({ root, cacheDir }: Workspace, options: { parser?: 'tsc'; detectJSDocImports?: boolean } = {}) {
  const config = join(cacheDir, 'rules.json')
  writeFileSync(config, JSON.stringify({
    forbidden: [{ name: rule, severity: 'warn', from: { path: '^apps/desktop/' }, to: { path: '^packages/database/' } }],
    options: { ...options, tsConfig: { fileName: 'tsconfig.json' } },
  }))
  const { result } = await runJsonCli({ command, cwd: root, args: ['--config', config, '-T', 'json', 'apps', 'packages'] })
  assert.ok(result && typeof result === 'object' && 'modules' in result && 'summary' in result)
  assert.ok(result.summary && typeof result.summary === 'object' && 'violations' in result.summary)
  assert.ok(Array.isArray(result.modules))
  assert.ok(Array.isArray(result.summary.violations))
  const resolved: string[][] = []
  const unresolved: string[][] = []
  for (const module of result.modules) {
    for (const edge of module.dependencies) {
      assert.equal(typeof edge.couldNotResolve, 'boolean')
      const target = edge.couldNotResolve ? unresolved : resolved
      target.push([module.source, edge.resolved])
    }
  }
  return { resolved, unresolved, violations: result.summary.violations }
}

test('linked workspaces resolve all imports and flag only the forbidden edge', async () => {
  await withScenario('E05', async workspace => {
    const { resolved, unresolved, violations } = await scan(workspace)
    assert.deepEqual(resolved.sort(), [...expected].sort())
    assert.deepEqual(unresolved, [])
    assert.equal(violations.length, 1)
    assert.equal(violations[0].rule.name, rule)
    assert.equal(violations[0].from, desktop)
    assert.equal(violations[0].to, database)

    writeFileSync(join(workspace.root, desktop), "import { heading } from '@fixture/components'\nexport const title = heading('Desktop')\n")
    const clean = await scan(workspace)
    assert.deepEqual(clean.violations, [])
    assert.deepEqual(clean.unresolved, [])
    assert.deepEqual(clean.resolved.sort(), expected.filter(([, to]) => to !== database).sort())
  })
})

test('unlinked workspaces distinguish unresolved package names from resolved relative imports', async () => {
  for (const id of ['E04', 'E03'] as const) {
    await withScenario(id, async workspace => {
      const { resolved, unresolved } = await scan(workspace)
      const relative = (from: string) => id === 'E03' && from === database
      assert.deepEqual(resolved, expected.filter(([from]) => relative(from)))
      const names = expected.filter(([from]) => !relative(from)).map(([from, to]) => [from, '@fixture/' + to.split('/')[1]])
      assert.deepEqual(unresolved.sort(), names.sort())
    })
  }
})

test('adapter separates unresolved imports from resolved consumers', async () => {
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    await withScenario(id, workspace => withAdapter(dependencyCruiser(), workspace, async session => {
      const packageName = scenarios[id].target
      const reference = groundTruth(workspace.root)
      assert.deepEqual(reference.unresolved, [])
      const { result } = await session.query({ kind: 'direct-importers', packageName })
      assert.ok(result.status !== 'unsupported')
      assert.equal(result.evidence, 'imports')
      if (['E01', 'E02', 'E03', 'E04'].includes(id)) {
        assert.equal(result.status, 'partial', id)
        assert.ok(result.reason.includes('→ ' + packageName))
        assert.deepEqual(result.packages, id === 'E03' ? ['@fixture/database'] : [], id)
        assert.notDeepEqual(result.packages, reference.reverse[packageName], id)
      } else {
        assert.equal(result.status, 'ok', id)
        assert.deepEqual(result.packages, reference.reverse[packageName], id)
      }
    }))
  }
})

test('JSDoc detection requires the option even with the TypeScript parser', async () => {
  await withScenario('E05', async workspace => {
    const source = 'apps/web/types.js'
    const target = 'packages/shared/types.ts'
    writeFileSync(join(workspace.root, target), 'export type Label = string\n')
    writeFileSync(join(workspace.root, source),
      "/** @type {import('../../packages/shared/types.ts').Label} */\nexport const label = 'web'\n")
    for (const options of [{}, { parser: 'tsc' }, { detectJSDocImports: true },
      { parser: 'tsc', detectJSDocImports: true }] as const) {
      const { resolved, unresolved } = await scan(workspace, options)
      const edges = 'detectJSDocImports' in options ? [...expected, [source, target]] : [...expected]
      assert.deepEqual(unresolved, [])
      assert.deepEqual(resolved.sort(), edges.sort(), JSON.stringify(options))
    }
  })
})
