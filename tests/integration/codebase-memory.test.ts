import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { test, type TestContext } from 'node:test'
import { runCli } from '../../src/clients/cli-client.ts'
import { withMcp } from '../../src/clients/mcp-client.ts'

import { codebaseMemory } from '../../src/adapters/codebase-memory.ts'
import { withAdapter } from '../../src/adapters/benchmark-adapter.ts'

function fixture(t: TestContext) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'repomind-cbm-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const cwd = join(home, 'fixture')
  cpSync('fixtures/typescript-monorepo', cwd, {
    recursive: true,
    filter: path => basename(path) !== 'node_modules',
  })
  return { root: cwd, cacheDir: home }
}

test('Codebase Memory MCP indexes a disposable fixture and reopens its graph', async t => {
  const { root: cwd, cacheDir: home } = fixture(t)
  const config = {
    command: resolve('.benchmark/cbm/codebase-memory-mcp'),
    args: ['--ui=false'], cwd,
    env: { HOME: home, CBM_CACHE_DIR: join(home, 'cache') },
  }
  const version = await runCli({ ...config, args: ['--version'] })
  assert.equal((version.stdout + version.stderr).trim(), 'codebase-memory-mcp 0.13.0')
  const indexed = await withMcp(config, async session => {
    const tools = await session.listTools()
    t.diagnostic(tools.map(tool => tool.name).join(', '))
    for (const [name, keys] of Object.entries({
      index_repository: ['repo_path'], index_status: ['project'], query_graph: ['project', 'query'],
    })) {
      const schema = tools.find(tool => tool.name === name)?.inputSchema
      for (const key of keys) assert.ok(schema?.required?.includes(key), name + '.' + key)
    }
    const { result } = await session.callTool('index_repository', { repo_path: cwd, async: false })
    assert.ok(!result.isError && Array.isArray(result.content))
    const graph = JSON.parse(result.content[0].text)
    assert.ok(graph.project && graph.nodes > 0 && graph.edges > 0)
    assert.equal(graph.parse_unusable_count, 0)
    t.diagnostic(JSON.stringify({ nodes: graph.nodes, edges: graph.edges, unresolved: graph.unresolved_calls_count }))
    return { project: graph.project, nodes: graph.nodes, edges: graph.edges }
  })
  await withMcp(config, async session => {
    const { result } = await session.callTool('index_status', { project: indexed.project, format: 'json' })
    assert.ok(!result.isError && Array.isArray(result.content))
    const status = JSON.parse(result.content[0].text)
    assert.equal(status.status, 'ready')
    assert.equal(status.root_path, cwd)
    assert.equal(status.project, indexed.project)
    assert.equal(status.nodes, indexed.nodes)
    assert.equal(status.edges, indexed.edges)
  })
})

for (const edge of ['IMPORTS', 'CALLS'] as const) {
  for (const modified of [false, true]) {
    test(edge + (modified ? ' without a call' : ' on original workspace'), async t => {
      const workspace = fixture(t)
      if (modified) {
        writeFileSync(join(workspace.root, 'packages/database/index.ts'),
          "import { normalize } from '@fixture/shared'\nexport function readLabel() { return normalize.name }\n")
      }
      await withAdapter(codebaseMemory(edge), workspace, async session => {
        const cases = [
          ['shared', modified ? ['components'] : ['components', 'database']],
          ['components', ['desktop', 'web']],
          ['database', ['desktop']],
        ] as const
        for (const [name, callers] of modified ? cases.slice(0, 1) : cases) {
          const { result } = await session.query({ kind: 'direct-importers', packageName: '@fixture/' + name })
          t.diagnostic(name + ' ' + JSON.stringify(result))
          assert.equal(result.status, edge === 'CALLS' ? 'partial' : 'ok')
          assert.ok(result.responseBytes > 0)
          // Pin observed behavior, including the missing workspace IMPORTS edges in 0.13.0.
          assert.deepEqual(result.packages, edge === 'IMPORTS' ? [] : callers.map(p => '@fixture/' + p))
        }
      })
    })
  }
}

test('relative import control', async t => {
  const workspace = fixture(t)
  writeFileSync(join(workspace.root, 'packages/database/index.ts'),
    "import { normalize } from '../shared/index'\nexport function readLabel() { return normalize.name }\n")
  await withAdapter(codebaseMemory(), workspace, async session => {
    const { result } = await session.query({ kind: 'direct-importers', packageName: '@fixture/shared' })
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.status, 'ok')
    assert.deepEqual(result.packages, ['@fixture/database'])
  })
})
