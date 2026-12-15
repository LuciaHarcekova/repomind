import { test } from 'node:test'
import assert from 'node:assert/strict'
import { benchmark } from '../src/benchmark-tools.ts'
import { renderReport, type Batch } from '../src/reporter.ts'

const batch = (runs: Batch['runs']) => renderReport({
  started: '2026-12-14', repetitions: 3, runs,
  machine: { platform: 'linux', release: '6', arch: 'x64', node: '24' },
})

test('exact candidates stay partial and errors do not become zero scores', async () => {
  const run = await benchmark({
    id: 'codebase-memory-calls',
    async initialize() {},
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'partial', evidence: 'calls', reason: 'calls' } } },
    async query() { return { status: 'ok', packages: ['@fixture/components', '@fixture/database'], responseBytes: 120 } },
    async dispose() {},
  }, 'no-call')
  assert.ok('results' in run)
  const report = batch([run, { id: run.id, variant: 'original', error: 'closed' }])
  assert.match(report, /Calls \| Error \| 3\/3/)
  assert.match(report, /120 \| None \| None \| partial/)
  assert.ok(report.includes(run.fixtureSha256))
  assert.ok(report.includes('closed'))
  run.results[0].attempts.pop()
  assert.match(batch([run]), /Untested \| Incomplete/)
})

test('failed attempts list distinct missing and extra packages', async () => {
  const run = await benchmark({
    id: 'codebase-memory',
    async initialize() {},
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    async query() { return { status: 'ok', packages: ['@fixture/components', '@fixture/web'], responseBytes: 12 } },
    async dispose() {},
  }, 'no-call')
  const report = batch([run])
  assert.match(report, /Imports \| Untested \| 0\/3/)
  assert.match(report, /database \| web \| failed/)
})
