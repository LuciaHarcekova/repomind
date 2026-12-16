import assert from 'node:assert/strict'
import { test } from 'node:test'
import { selectTools } from '../src/tool-selection.ts'
import { modes, primaryModes } from '../src/tool-registry.ts'

test('omitting --tools and requesting all preserve registered modes', () => {
  for (const args of [[], ['--tools', 'all']]) {
    const selection = selectTools(args)
    assert.deepEqual(selection.primary, primaryModes)
    assert.deepEqual(selection.modes, modes)
  }
})

test('only Memory includes its diagnostic calls mode', () => {
  const index = selectTools(['--tools', 'codebase-index'])
  assert.deepEqual(index.modes.map(m => m.id), ['codebase-index'])
  const memory = selectTools(['--tools=codebase-memory'])
  assert.deepEqual(memory.primary.map(m => m.id), ['codebase-memory'])
  assert.deepEqual(memory.modes.map(m => m.id), ['codebase-memory', 'codebase-memory-calls'])
})

test('comma-separated and repeated selections run once in registry order', () => {
  const args = ['--tools', 'codebase-memory,codebase-index', '--tools', 'codebase-memory']
  assert.deepEqual(selectTools(args).ids, ['codebase-index', 'codebase-memory'])
})

test('invalid selections fail before execution', () => {
  for (const value of ['', 'typo', 'codebase-memory-calls', 'all,codebase-index', 'codebase-index,'])
    assert.throws(() => selectTools(['--tools', value]), /Choose --tools/)
  assert.throws(() => selectTools(['--tools']))
  assert.throws(() => selectTools(['--tool', 'all']))
})
