import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js'
import { isTimeout, reliability } from '../src/metrics.ts'

const answer = (durationMs: number | null, ...packages: string[]) =>
  ({ status: 'ok', packages, durationMs } as const)

test('consistency normalizes package order and duplicates across completed queries', () => {
  const stats = reliability([answer(9,'a','b'), answer(1,'b','a','a'), answer(3,'a')], 3)
  assert.equal(stats.consistency, 2/3)
  assert.equal(stats.successRate, 1)
  assert.deepEqual(stats.latency, { minMs: 1, medianMs: 3, maxMs: 9, rangeMs: 8 })
})

test('consistent empty partial answers can be fast and still miss every importer', () => {
  const stats = reliability([0,8,2,4].map(durationMs => ({status:'partial', durationMs, packages:[]})), 4)
  assert.equal(stats.consistency, 1)
  assert.equal(stats.latency?.medianMs, 3)
})

test('unsupported and missing attempts stay separate from errors and timeouts', () => {
  const stats = reliability([answer(4), {status:'unsupported'}, {status:'error'},
    {status:'error', timedOut:true}], 5)
  assert.deepEqual(stats, {
    planned:5, completed:1, unsupported:1, missing:1, errors:1, timeouts:1,
    successRate:1/3, errorRate:1/3, timeoutRate:1/3, consistency:null, latency:null,
  })
})

test('missing timings and absent denominators stay undefined', () => {
  assert.equal(reliability([], 3).successRate, null)
  assert.equal(reliability([{ status:'unsupported' }], 1).timeoutRate, null)
  assert.equal(reliability([answer(null),answer(2)], 2).latency, null)
  assert.equal(reliability([answer(1),answer(2)], 3).latency, null)
  assert.throws(() => reliability([], 0), RangeError)
  assert.throws(() => reliability([answer(1),answer(1)], 1), RangeError)
})

test('MCP and Node timeouts are distinguished from other errors', () => {
  assert.ok(isTimeout(new McpError(ErrorCode.RequestTimeout, 'deadline')))
  assert.ok(isTimeout(Object.assign(new Error(), {code:'ETIMEDOUT'})))
  assert.ok(!isTimeout(new McpError(ErrorCode.ConnectionClosed, 'closed')))
  assert.ok(!isTimeout(new Error('invalid timeout setting')))
})
