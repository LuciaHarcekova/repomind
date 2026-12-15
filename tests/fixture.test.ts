import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, realpathSync, readFileSync, rmSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { groundTruth } from '../src/ground-truth.ts'

const expected = {
  desktop: ['components', 'database'],
  web: ['components'],
  components: ['shared'],
  database: ['shared'],
  shared: [],
}

test('workspace manifests and resolved imports match the reference graph', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'repomind-fixture-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  cpSync(new URL('../fixtures/typescript-monorepo/', import.meta.url), root, {
    recursive: true,
    filter: path => basename(path) !== 'node_modules',
  })
  execFileSync('npm', ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: root })

  const graph = groundTruth(root)
  assert.deepEqual(graph.unresolved, [])
  const edges = new Map<string, Set<string>>()
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const result = next(specifier, context)
      if (context.parentURL?.startsWith(pathToFileURL(root + '/').href)) {
        const from = basename(dirname(fileURLToPath(context.parentURL)))
        const to = basename(dirname(fileURLToPath(result.url)))
        if (!edges.has(from)) edges.set(from, new Set())
        edges.get(from)!.add(to)
      }
      return result
    },
  })
  t.after(() => hooks.deregister())

  for (const app of ['desktop', 'web']) {
    const entry = pathToFileURL(join(root, 'apps', app, 'index.ts'))
    assert.equal((await import(entry.href)).title, app.toUpperCase())
  }
  for (const [name, deps] of Object.entries(expected)) {
    const group = ['desktop', 'web'].includes(name) ? 'apps' : 'packages'
    const manifest = JSON.parse(readFileSync(join(root, group, name, 'package.json'), 'utf8'))
    assert.equal(manifest.name, '@fixture/' + name)
    assert.deepEqual(graph.direct[manifest.name], deps.map(d => '@fixture/' + d))
    assert.deepEqual(Object.keys(manifest.dependencies ?? {}).sort(), deps.map(d => '@fixture/' + d))
    assert.deepEqual([...(edges.get(name) ?? [])].sort(), deps, name)
  }
})
