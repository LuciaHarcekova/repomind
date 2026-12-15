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
  }, 'E02')
  assert.ok('results' in run)
  const report = batch([run, { id: run.id, variant: 'E04', error: 'closed' }])
  assert.match(report, /Calls \| 3\/3 \| Error/)
  assert.match(report, /120 \| None \| None \| partial/)
  assert.ok(report.includes(run.fixtureSha256))
  assert.ok(report.includes('closed'))
  assert.match(report, /Calls \| Partial \| 100.0% \(1\)/)
  assert.match(report, /Calls \| 6 \| 0 \| 3 \| 0 \| 0 \| 0 \| 3/)
  assert.doesNotMatch(report, /Calls \| Direct/)
  run.results[0].attempts.pop()
  assert.match(batch([run]), /Calls \| Incomplete/)
})

test('failed attempts list distinct missing and extra packages', async () => {
  const run = await benchmark({
    id: 'codebase-memory',
    async initialize() {},
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    async query() { return { status: 'ok', packages: ['@fixture/components', '@fixture/web'], responseBytes: 12 } },
    async dispose() {},
  }, 'E02')
  const report = batch([run])
  assert.match(report, /Imports \| 0\/3/)
  assert.match(report, /database \| web \| failed/)
})

test('undefined ratios do not dilute averages and legacy reports still render', async () => {
  const tool = {
    id: 'codebase-memory',
    async initialize() {},
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } as const },
    async query() { return { status: 'ok', packages: [], responseBytes: 2 } as const },
    async dispose() {},
  }
  const missed = await benchmark(tool, 'E01')
  const empty = await benchmark(tool, 'E11')
  const report = batch([missed, empty])
  assert.ok(report.includes('Imports | Direct | — | 0.0% (1) | 0.0% (1) | 50.0% (2)'))
  assert.ok(report.includes('Imports | 6/6 | 0.0% | 0.0% | 100.0% (2)'))
  const legacy = JSON.parse(JSON.stringify([{ ...missed, variant: 'original' }]))
  delete legacy[0].results[0].accuracy
  const old = batch(legacy)
  assert.match(old, /Original fixture/)
  assert.doesNotMatch(old, /Capability coverage/)
})

test('unsupported attempts and timeouts have separate counts and denominators', async () => {
  let n = 0
  const run = await benchmark({
    id: 'test',
    async initialize() {},
    async index() { return { version: 'test' } },
    async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
    async query() {
      if (++n === 1) return { status: 'unsupported', reason: 'missing' }
      if (n === 2) throw new DOMException('deadline', 'TimeoutError')
      return { status: 'ok', packages: [], responseBytes: 2 }
    },
    async dispose() {},
  }, 'E11')
  const report = batch([run])
  assert.ok(report.includes('test | 3 | 1 | 0 | 1 | 0 | 1 | 0'))
  assert.ok(report.includes('test | 1/2 | 0.0% | 50.0% | — | — | —'))
})
