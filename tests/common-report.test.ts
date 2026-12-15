import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeEdit, describeProbe } from '../src/common-report.ts'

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
