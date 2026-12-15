import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js'

export function isTimeout(error: unknown) {
  if (error instanceof McpError) return error.code === ErrorCode.RequestTimeout
  return error instanceof Error && (error.name === 'TimeoutError' ||
    ('code' in error && error.code === 'ETIMEDOUT'))
}

type Attempt =
  | { status: 'ok' | 'partial'; packages: readonly string[]; durationMs: number | null }
  | { status: 'error'; timedOut?: boolean }
  | { status: 'unsupported' }

/** One target, fixture, and query mode. Correctness is evaluated separately. */
export function reliability<T extends Attempt>(attempts: readonly T[], planned: number) {
  if (!Number.isSafeInteger(planned) || planned < 1 || attempts.length > planned)
    throw new RangeError('Expected a positive repetition count covering every attempt')

  const frequencies = new Map<string, number>()
  const times: number[] = []
  let completed = 0, unsupported = 0, errors = 0, timeouts = 0, mostFrequent = 0
  for (const attempt of attempts) {
    if (attempt.status === 'unsupported') {
      unsupported++
    } else if (attempt.status === 'error') {
      if (attempt.timedOut) timeouts++
      else errors++
    } else {
      completed++
      const key = JSON.stringify([...new Set(attempt.packages)].sort())
      const count = (frequencies.get(key) ?? 0) + 1
      frequencies.set(key, count)
      mostFrequent = Math.max(mostFrequent, count)
      const ms = attempt.durationMs
      if (ms !== null && Number.isFinite(ms) && ms >= 0) times.push(ms)
    }
  }

  const attempted = completed + errors + timeouts
  const rate = (count: number) => attempted ? count / attempted : null
  times.sort((a, b) => a - b)
  const middle = Math.floor(times.length / 2)
  const latency = times.length === planned ? {
    minMs: times[0],
    medianMs: planned % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2,
    maxMs: times[planned - 1],
    rangeMs: times[planned - 1] - times[0],
  } : null

  return {
    planned, completed, unsupported, errors, timeouts, missing: planned - attempts.length,
    successRate: rate(completed), errorRate: rate(errors), timeoutRate: rate(timeouts),
    consistency: completed >= 2 ? mostFrequent / completed : null,
    latency,
  }
}
