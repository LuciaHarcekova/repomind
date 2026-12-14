import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { codebaseIndex } from '../../src/adapters/codebase-index.ts'
import { withAdapter } from '../../src/adapters/benchmark-adapter.ts'

function fixture(t: TestContext) {
  const cacheDir = mkdtempSync(resolve('.benchmark/cbi-run-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  const root = join(cacheDir, 'fixture')
  cpSync('fixtures/typescript-monorepo', root, {
    recursive: true,
    filter: path => basename(path) !== 'node_modules',
  })
  return { root, cacheDir }
}

test('Codebase Index returns scoped impact candidates for workspace exports', async t => {
  await withAdapter(codebaseIndex(), fixture(t), async session => {
    assert.equal(session.version, '2.1.3')
    assert.equal(session.capabilities['direct-importers'].status, 'partial')
    t.diagnostic('Ready in ' + session.readyMs.toFixed(1) + ' ms')
    const missing = await session.query({ kind: 'direct-importers', packageName: '@fixture/unknown' })
    assert.equal(missing.result.status, 'unsupported')
    for (const [name, expected] of [
      ['shared', ['components', 'database']],
      ['components', ['desktop', 'web']],
      ['database', ['desktop']],
    ] as const) {
      const query = await session.query({ kind: 'direct-importers', packageName: '@fixture/' + name })
      t.diagnostic(name + ' ' + JSON.stringify(query))
      assert.equal(query.result.status, 'partial')
      assert.ok(query.result.responseBytes > 0)
      assert.deepEqual(query.result.packages, expected.map(p => '@fixture/' + p))
    }
  })
})

test('import without a call remains partial', async t => {
  const workspace = fixture(t)
  writeFileSync(join(workspace.root, 'packages/database/index.ts'),
    "import { normalize } from '@fixture/shared'\nexport function readLabel() { return normalize.name }\n")
  await withAdapter(codebaseIndex(), workspace, async session => {
    const { result } = await session.query({ kind: 'direct-importers', packageName: '@fixture/shared' })
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.status, 'partial')
    // Revisit this limitation when upgrading Codebase Index.
    assert.deepEqual(result.packages, ['@fixture/components'])
  })
})
