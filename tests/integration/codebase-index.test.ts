import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { test } from 'node:test'
import { runCli } from '../../src/clients/cli-client.ts'
import { withMcp } from '../../src/clients/mcp-client.ts'

test('Codebase Index indexes the isolated fixture and exposes MCP operations', async t => {
  const home = mkdtempSync(resolve('.benchmark/cbi-run-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const cwd = join(home, 'fixture')
  cpSync('fixtures/typescript-monorepo', cwd, {
    recursive: true,
    filter: path => basename(path) !== 'node_modules',
  })
  const env = { HOME: resolve('.benchmark/cbi'), XDG_CACHE_HOME: resolve('.benchmark/cbi') }
  const command = resolve('.benchmark/cbi/bin/codebase-index')
  const config = { command, cwd, env }
  const version = await runCli({ cwd, env, command: resolve('.benchmark/cbi/bin/python'),
    args: ['-c', 'from importlib.metadata import version; print(version("codebase-index"))'] })
  assert.equal(version.stdout.trim(), '2.1.3')
  const build = await runCli({ ...config, args: ['--root', cwd, '--json', 'index'] })
  const stats = JSON.parse(build.stdout)
  t.diagnostic(build.stdout.trim())
  assert.equal(stats.parse_failed, 0, 'Check the TypeScript parser with npm run setup:cbi')
  assert.ok(stats.indexed > 0 && stats.symbols > 0)
  await withMcp({ ...config, args: ['mcp', '--root', cwd] }, async session => {
    const tools = await session.listTools()
    t.diagnostic(tools.map(tool => tool.name).sort().join(', '))
    const schema = tools.find(tool => tool.name === 'impact_of')?.inputSchema
    assert.ok(schema)
    assert.ok(schema.required?.includes('target'))
    for (const key of ['target', 'depth', 'direction']) assert.ok(schema.properties?.[key])
    const { result } = await session.callTool('healthcheck')
    assert.ok(!result.isError)
    assert.ok(Array.isArray(result.content))
    const content = result.content[0]
    assert.equal(content.type, 'text')
    const health = JSON.parse(content.text)
    assert.equal(health.package_version, version.stdout.trim())
    assert.equal(health.root, cwd)
    assert.equal(health.index.path, join(cwd, '.claude/cache/codebase-index/index.sqlite'))
    assert.equal(health.index.exists, true)
    assert.equal(health.index.stale, false)
  })
})
