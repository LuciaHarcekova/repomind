import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plan } from '../src/runner.ts'

test('each task and repetition includes A, B and C exactly once', () => {
  const { runs } = plan(42)
  assert.equal(runs.length, 45)
  assert.equal(new Set(runs.map(r => [r.task,r.repetition,r.configuration.id].join())).size, 45)
  for (let i = 0; i < runs.length; i += 3)
    assert.deepEqual(runs.slice(i,i+3).map(r => r.configuration.id).sort(), ['A','B','C'])
})

test('the seed reproduces the schedule', () => {
  assert.deepEqual(plan(42), plan(42))
  assert.notDeepEqual(plan(42).runs, plan(43).runs)
  assert.throws(() => plan(NaN))
})
