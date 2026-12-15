import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { groundTruth } from '../src/ground-truth.ts'

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'repomind-reference-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  cpSync('fixtures/typescript-monorepo', root, {
    recursive: true, filter: path => basename(path) !== 'node_modules',
  })
  return root
}

test('unlinked fixture matches the independently verified reference graph', t => {
  assert.deepEqual(groundTruth(fixture(t)), {
    direct: {
      '@fixture/components': ['@fixture/shared'],
      '@fixture/database': ['@fixture/shared'],
      '@fixture/desktop': ['@fixture/components', '@fixture/database'],
      '@fixture/shared': [],
      '@fixture/web': ['@fixture/components'],
    },
    reverse: {
      '@fixture/components': ['@fixture/desktop', '@fixture/web'],
      '@fixture/database': ['@fixture/desktop'],
      '@fixture/desktop': [],
      '@fixture/shared': ['@fixture/components', '@fixture/database'],
      '@fixture/web': [],
    },
    unresolved: [],
  })
})

test('source edits override manifest dependencies and exclude non-value imports', t => {
  const root = fixture(t)
  const file = join(root, 'packages/database/index.ts')
  writeFileSync(file, `
    // import '@fixture/shared'
    import type { normalize } from '@fixture/shared'
    import { type Other } from '@fixture/shared'
    export { normalize } from '@fixture/shared'
    void import('@fixture/shared')
    import './index.ts'
    import '@fixture/components'
    import '@fixture/components'
  `)
  const graph = groundTruth(root)
  assert.deepEqual(graph.unresolved, [])
  assert.deepEqual(graph.direct['@fixture/database'], ['@fixture/components'])
  assert.deepEqual(graph.reverse['@fixture/shared'], ['@fixture/components'])
})

test('both workspace and relative imports count without a call', t => {
  const root = fixture(t)
  for (const specifier of ['@fixture/shared', '../shared/index.js', '../shared/index.ts']) {
    writeFileSync(join(root, 'packages/database/index.ts'),
      `import { normalize } from '${specifier}'\nexport const label = normalize.name`)
    const graph = groundTruth(root)
    assert.deepEqual(graph.unresolved, [])
    assert.deepEqual(graph.reverse['@fixture/shared'], ['@fixture/components', '@fixture/database'])
  }
})

test('unresolved paths retain evidence and invalid syntax stops evaluation', t => {
  const root = fixture(t)
  const file = join(root, 'apps/web/index.ts')
  writeFileSync(file, "// missing file\nimport './missing.js'")
  assert.deepEqual(groundTruth(root).unresolved, [
    { file: join('apps', 'web', 'index.ts'), line: 2, specifier: './missing.js' },
  ])
  writeFileSync(file, 'import {')
  assert.throws(() => groundTruth(root), /expected/i)
})
