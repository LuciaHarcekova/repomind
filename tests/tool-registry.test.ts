import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { profiles } from '../src/benchmark-capabilities.ts'
import { modes, primaryModes } from '../src/tool-registry.ts'

test('each mode has a unique ID, matching evidence and fresh adapters', () => {
  assert.deepEqual(modes.map(mode => mode.id).sort(), Object.keys(profiles).sort())
  for (const mode of modes) {
    const { kind, adapter } = mode.create()
    assert.equal(adapter.id, mode.id)
    assert.equal(kind, 'direct-importers' in mode.profile ? mode.profile['direct-importers'] : 'symbols')
    assert.notEqual(adapter, mode.create().adapter)
  }
})

test('diagnostic calls reuse the Memory pin without duplicating resource measurements', () => {
  assert.deepEqual(primaryModes.map(mode => mode.id), ['codebase-index', 'codebase-memory', 'tokensave', 'dependency-cruiser', 'codegraph-mcp', 'codescale', 'codegraph'])
  assert.equal(modes.find(mode => mode.id === 'codebase-memory-calls')?.tool, primaryModes[1].tool)
})

test('setup commands use the registered runtime pins', () => {
  for (const { tool } of primaryModes) {
    const version = execFileSync(process.execPath, ['src/tool-config.ts', tool.id], { encoding: 'utf8' })
    assert.equal(version.trim(), tool.version)
  }
})
