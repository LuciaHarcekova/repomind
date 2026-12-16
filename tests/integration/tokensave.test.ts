import { tokenSave } from '../../src/adapters/tokensave.ts'
import { withAdapter } from '../../src/adapters/benchmark-adapter.ts'
import assert from 'node:assert/strict'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { withScenario } from '../../benchmarks/correctness/scenarios.ts'
import { runCli } from '../../src/clients/cli-client.ts'
import { withMcp, type connectMcp } from '../../src/clients/mcp-client.ts'
import { tokenSaveTool } from '../../src/tool-config.ts'

function jsonQuery(session: Awaited<ReturnType<typeof connectMcp>>) {
  return async function query(name: string, args: Record<string, unknown> = {}) {
    const { result } = await session.callTool('tokensave_' + name, args)
    assert.ok(!result.isError && Array.isArray(result.content), name)
    const block = result.content[0]
    assert.equal(block?.type, 'text')
    return JSON.parse(block.text)
  }
}

test('TokenSave discovers extended MCP tools and returns structured fixture data', async t => {
  await withScenario('E04', async ({ root, cacheDir }) => {
    const config = {
      command: tokenSaveTool.command, cwd: root,
      env: { HOME: cacheDir, TOKENSAVE_TELEMETRY: 'off' },
    }
    await runCli({ ...config, args: ['init', '--no-git-hook', '.'] })
    await withMcp({ ...config, args: ['serve'] }, async session => {
      const initial = await session.listTools()
      assert.ok(initial.some(tool => tool.name === 'tokensave_more'))
      const discovery = await session.callTool('tokensave_more', { area: 'all' })
      assert.ok(!discovery.result.isError)
      const tools = await session.listTools()
      t.diagnostic(initial.length + ' initial tools, ' + tools.length + ' after discovery')
      for (const [name, fields] of Object.entries({
        status: [], search: ['query', 'format', 'ids'], body: ['node_id', 'format'],
        imports: ['module', 'depth'], diff_context: ['files'], impact: ['symbol'],
        rename: ['node_id', 'new_name', 'dry_run'],
      })) {
        const tool = tools.find(item => item.name === 'tokensave_' + name)
        assert.ok(tool, 'Missing ' + name)
        for (const field of fields) assert.ok(tool.inputSchema.properties?.[field], name + '.' + field)
      }

      const query = jsonQuery(session)
      const status = await query('status')
      assert.equal(status.project_root, root)
      assert.equal(status.last_full_index_version, tokenSaveTool.version)
      assert.ok(status.file_count > 0 && status.node_count > 0)

      const file = 'packages/shared/index.ts'
      const hits = await query('search', { query: 'normalize', format: 'json', ids: true })
      assert.ok(Array.isArray(hits))
      const definitions = hits.filter(hit => hit.name === 'normalize' && hit.kind === 'function')
      assert.equal(definitions.length, 1)
      const [definition] = definitions
      assert.equal(definition.file, file)
      assert.ok(typeof definition.id === 'string' && definition.id.length)
      const source = await query('body', { node_id: definition.id, format: 'json' })
      assert.equal(source.matches.length, 1)
      assert.equal(source.matches[0].id, definition.id)
      assert.equal(source.matches[0].body, readFileSync(join(root, file), 'utf8').trim())

      const imports = await query('imports', { module: 'packages/database/index.ts', depth: 1 })
      assert.ok(Array.isArray(imports.dependencies) && Array.isArray(imports.cycles))
      t.diagnostic(status.edge_count + ' graph edges, ' + imports.dependencies.length + ' database dependencies')
      const diff = await query('diff_context', { files: [file] })
      assert.deepEqual(diff.changed_files, [file])
      assert.ok(Array.isArray(diff.modified_symbols))
      const impact = await query('impact', { symbol: 'normalize' })
      assert.equal(impact.matches[0].node_id, definition.id)
      assert.ok(Array.isArray(impact.matches[0].nodes))
    })
  })
})

test('TokenSave adapter preserves impact evidence across restarts', async () => {
  await withScenario('E04', async workspace => {
    const adapter = tokenSave()
    await withAdapter(adapter, workspace, async session => {
      const task = { kind: 'direct-importers', packageName: '@fixture/shared' } as const
      for (const restart of [false, true]) {
        if (restart) await adapter.restart()
        const { result } = await session.query(task)
        assert.equal(result.status, 'partial')
        assert.equal(result.evidence, 'impact')
        assert.ok(result.responseBytes > 0)
      }
      const missing = await session.query({ ...task, packageName: '@fixture/unknown' })
      assert.equal(missing.result.status, 'unsupported')
    })
  })
})

test('rename preview distinguishes two normalize definitions and preserves source files', async t => {
  await withScenario('E04', async ({ root, cacheDir }) => {
    const shared = 'packages/shared/index.ts'
    const consumer = 'packages/database/index.ts'
    const unrelated = 'packages/components/index.ts'
    writeFileSync(join(root, consumer), [
      "import { normalize } from '../shared/index.ts'",
      "export function readLabel(){return normalize('Hi')}",
    ].join('\n'))
    writeFileSync(join(root, unrelated), [
      'export function normalize(label: string) {return label.toUpperCase()}',
      'export function heading(label: string){return normalize(label)}',
    ].join('\n'))
    const sources = () => globSync('**/*.ts', { cwd: root }).sort()
      .map(file => [file, readFileSync(join(root, file), 'utf8')])
    const before = sources()
    const config = { command: tokenSaveTool.command, cwd: root, env: { HOME: cacheDir, TOKENSAVE_TELEMETRY: 'off' } }
    await runCli({ ...config, args: ['init', '--no-git-hook', '.'] })
    await withMcp({ ...config, args: ['serve'] }, async session => {
      const query = jsonQuery(session)
      await session.callTool('tokensave_more', { area: 'all' })
      const hits = await query('search', { query: 'normalize', ids: true, format: 'json' })
      assert.ok(Array.isArray(hits))
      const definitions = hits.filter(h => h.kind === 'function' && h.name === 'normalize')
      assert.deepEqual(definitions.map(h => h.file).sort(), [unrelated, shared])
      const id = definitions.find(h => h.file === shared)?.id
      assert.ok(typeof id === 'string' && id.length)
      const preview = await query('rename', { node_id: id, new_name: 'trimLabel', dry_run: true })
      assert.deepEqual(sources(), before)
      assert.equal(preview.dry_run, true)
      assert.equal(preview.symbol.id, id)
      assert.ok(Array.isArray(preview.diff))
      const patch: string = preview.diff.join('\n')
      assert.ok(patch.includes('+++ b/' + shared))
      assert.ok(patch.includes('+export function trimLabel('))
      assert.ok(!patch.includes(unrelated))
      const edits = patch.split('\n').filter(line => line.startsWith('+') && !line.startsWith('+++'))
      const correct = ['function trimLabel(', 'import { trimLabel }', "return trimLabel('Hi')"]
        .filter(site => edits.some(line => line.includes(site)))
      t.diagnostic(correct.length + '/3 expected edits in preview. ' + preview.apply)
    })
  })
})
