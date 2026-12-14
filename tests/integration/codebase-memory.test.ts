import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { runCli } from '../../src/clients/cli-client.ts'
import { withMcp } from '../../src/clients/mcp-client.ts'

test('Codebase Memory MCP indexes a disposable fixture and reopens its graph', async t => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'repomind-cbm-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const cwd = join(home, 'fixture')
  cpSync('fixtures/typescript-monorepo', cwd, {
    recursive: true,
    filter: path => basename(path) !== 'node_modules',
  })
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
