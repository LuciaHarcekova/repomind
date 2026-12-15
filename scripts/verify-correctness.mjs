// Independent Phase 5 check. Do not import the runner, evaluator or generated answer key.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const shared = ['components', 'database']
const cases = {
  E01: ['database', ['desktop']],
  E02: ['shared', shared],
  E03: ['shared', shared],
  E04: ['shared', shared],
  E05: ['shared', shared],
  E11: ['database', []],
  E12: ['database', []],
}
const modes = {
  'codebase-index': 'impact',
  'codebase-memory': 'imports',
  'codebase-memory-calls': 'calls',
}
const scoped = name => '@fixture/' + name

function verify(batch) {
  assert.equal(batch.repetitions, 3)
  assert.equal(batch.runs.length, 21)
  const snapshot = []
  for (const [variant, [target, names]] of Object.entries(cases)) {
    const expected = names.map(scoped)
    const group = batch.runs.filter(run => run.variant === variant)
    assert.equal(new Set(group.map(run => run.fixtureSha256)).size, 1, variant)
    for (const [id, evidence] of Object.entries(modes)) {
      const run = group.find(r => r.id === id)
      assert.ok(run?.version && run.fixtureSha256, variant + ' ' + id)
      assert.equal(run.results.length, 1)
      const [row] = run.results
      assert.equal(row.target, scoped(target))
      assert.deepEqual(row.expected, expected)
      assert.deepEqual(row.attempts.map(a => a.repetition), [1, 2, 3])
      const direct = evidence === 'imports'
      const values = { precision: [], recall: [], f1: [], exact: [] }
      for (const a of row.attempts) {
        assert.equal(a.evidence, evidence)
        assert.equal(a.status, direct ? 'ok' : 'partial')
        const actual = [...new Set(a.packages)].sort()
        const hits = actual.filter(name => expected.includes(name)).length
        const total = actual.length + expected.length
        const exact = 2 * hits === total
        assert.equal(a.exact, exact)
        assert.deepEqual(a.missing, expected.filter(name => !actual.includes(name)))
        assert.deepEqual(a.extra, actual.filter(name => !expected.includes(name)))
        const score = direct ? a.evaluation.accuracy : a.evaluation.diagnostic
        if (!direct) assert.equal(a.evaluation.accuracy, null)
        const metrics = {
          precision: actual.length ? hits / actual.length : null,
          recall: expected.length ? hits / expected.length : null,
          f1: total ? 2 * hits / total : null,
          exact,
        }
        for (const [key, value] of Object.entries(metrics)) {
          assert.equal(score[key], value)
          if (value !== null) values[key].push(Number(value))
        }
        snapshot.push({ variant, id, version: run.version, hash: run.fixtureSha256, repetition: a.repetition, actual })
      }
      assert.equal(row.status, direct ? (values.exact.every(Boolean) ? 'passed' : 'failed') : 'partial')
      for (const [key, samples] of Object.entries(values)) {
        const mean = samples.length ? samples.reduce((x, y) => x + y, 0) / samples.length : null
        assert.deepEqual((direct ? row.accuracy : row.diagnostic)[key], { count: samples.length, mean })
      }
    }
  }
  return snapshot
}

const files = process.argv.slice(2)
assert.equal(files.length, 2, 'Supply two Phase 5 benchmark JSON files')
const [first, second] = files.map(file => JSON.parse(readFileSync(file, 'utf8')))
assert.notEqual(first.started, second.started, 'Use distinct benchmark runs')
assert.deepEqual(first.machine, second.machine)
assert.deepEqual(verify(first), verify(second))
console.log('Verified 126 answers and scores. All 63 paired package sets match.')
