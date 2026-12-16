import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commonReport, describeEdit, describeProbe } from '../src/common-report.ts'

test('freshness distinguishes baseline mismatches, timeouts and measured recovery', () => {
  assert.equal(describeEdit(), 'Unscored (baseline)')
  assert.equal(describeEdit({ status: 'unscored', recoveryMs: null }), 'Unscored (removal unseen)')
  assert.equal(describeEdit({ status: 'timeout', recoveryMs: null }), 'timeout')
  assert.equal(describeEdit({ status: 'slow', recoveryMs: 5600.2 }), 'slow 5600 ms')
})

test('repeat latency includes correctness across all attempts', () => {
  const repeats = [true, false, true].map(exact => ({ score: { exact } }))
  assert.equal(describeProbe({ test: 'B12', repeats, medianMs: 2.1551 }), '2.16 ms (2/3 exact)')
})

test('missing scores cannot silently become mismatches', () => {
  assert.throws(() => describeProbe({ test: 'B05' }), /Missing score/)
  assert.equal(describeProbe({ test: 'B11', fullBody: false }), 'Incomplete')
  assert.equal(describeProbe({ test: 'B25', score: { exact: true } }), 'Exact')
})

function reportFixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'repomind-report-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  function save(key: string, value: unknown) {
    const path = join(dir, key + '.json')
    writeFileSync(path, JSON.stringify(value))
    return path
  }
  const modes = ['alpha', 'beta', 'gamma'].map((id, i) => ({
    id, tool: id, label: id, version: String(i + 1),
    profile: i === 1 ? { dependencies: 'impact' } : { dependencies: 'imports' },
  }))
  const results = [{ test: 'B06', score: { exact: true } }]
  const retrieval = modes.map(({ id, version }) => ({ id, version, results: structuredClone(results) }))
  retrieval[2].results[0].score.exact = false
  const empty = save('empty', { runs: [] })
  const boundaries = modes.map(({ id, version }) => ({ id, version, results: [
    ['B21', 'left.ts'], ['B21', 'right.ts'], ['B22', 'alias.ts'], ['B23', 'dynamic.ts'], ['B24', 'index.ts'],
  ].map(([test, probe]) => ({ test, probe, score: { exact: true } })) }))
  function render(selection = modes) {
    return commonReport(save('manifest', {
      modes: selection, resources: save('resources', { started: 'fixture', medians: [], runs: [] }),
      retrieval: save('retrieval', { runs: retrieval }), boundaries: save('boundaries', { runs: boundaries }),
      offline: empty, changes: empty, freshness: empty,
    }))
  }
  return { modes, retrieval, render }
}

test('recorded modes control order, versions and support independently of the current registry', t => {
  const { modes, render } = reportFixture(t)
  const report = render([modes[2], modes[0], modes[1]])
  assert.ok(report.includes('| Probe | gamma 3 | alpha 1 | beta 2 |'))
  assert.ok(report.includes('| B06 Direct | Mismatch | Exact | Exact (partial evidence) |'))
  assert.ok(report.includes('| B05 Function | Unsupported | Unsupported | Unsupported |'))
  assert.ok(render([modes[1]]).includes('| B06 Direct | Exact (partial evidence) |'))
  assert.ok(render(modes.slice(0, 2)).includes('| B06 Direct | Exact | Exact (partial evidence) |'))
})

test('incomplete or ambiguous scheduled results fail with the affected mode', t => {
  const { modes, render, retrieval } = reportFixture(t)
  assert.throws(() => render([modes[0], modes[0]]), /duplicate report modes/)
  const run = retrieval[0]
  run.results.push(run.results[0])
  assert.throws(() => render(), /Duplicate probe B06.*alpha/)
  run.results.length = 0
  assert.throws(() => render(), /Missing probe B06.*alpha/)
  run.version = 'wrong'
  assert.throws(() => render(), /Inconsistent version for alpha/)
  retrieval.shift()
  assert.throws(() => render(), /Missing retrieval run for alpha/)
})
