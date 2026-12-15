import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evaluatePackages } from '../src/evaluator.ts'

const cases = [
  ['missed dependency', ['components', 'database'], ['components'], 1, 0.5, 2/3, false],
  ['unexpected dependency', ['components'], ['components', 'web'], 0.5, 1, 2/3, false],
  ['empty response', ['components'], [], null, 0, 0, false],
  ['empty reference', [], ['web'], 0, null, 0, false],
  ['both empty', [], [], null, null, null, true],
  ['disjoint sets', ['shared'], ['web'], 0, 0, 0, false],
  ['duplicates and order', ['a', 'b', 'a'], ['b', 'b', 'a'], 1, 1, 1, true],
] as const

for (const [label, expected, returned, precision, recall, f1, exact] of cases) {
  test(label, () => {
    const score = evaluatePackages(expected, returned)
    assert.equal(score.precision, precision)
    assert.equal(score.recall, recall)
    assert.equal(score.f1, f1)
    assert.equal(score.exact, exact)
  })
}

test('scope and case matter, with sorted unique differences', () => {
  const score = evaluatePackages(
    ['@b/shared', '@a/web', '@a/shared', '@b/shared'],
    ['@c/shared', '@a/Web', '@a/shared', '@a/Web'],
  )
  assert.deepEqual(score, {
    tp: 1, fp: 2, fn: 2,
    missing: ['@a/web', '@b/shared'],
    extra: ['@a/Web', '@c/shared'],
    exact: false, precision: 1/3, recall: 1/3, f1: 1/3,
  })
})
