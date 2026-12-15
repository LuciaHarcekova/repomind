import type { ObservedResult } from './types/benchmark-result.ts'

/** Score one completed answer. Ratios are unrounded fractions or null when undefined. */
export function evaluatePackages(expected: readonly string[], returned: readonly string[]) {
  const reference = new Set(expected)
  const actual = new Set(returned)
  const missing = [...reference].filter(name => !actual.has(name)).sort()
  const extra = [...actual].filter(name => !reference.has(name)).sort()
  const tp = reference.size - missing.length
  const total = reference.size + actual.size

  return {
    tp,
    fp: extra.length,
    fn: missing.length,
    missing,
    extra,
    exact: missing.length === 0 && extra.length === 0,
    precision: actual.size ? tp / actual.size : null,
    recall: reference.size ? tp / reference.size : null,
    f1: total ? 2 * tp / total : null,
  }
}

/** Keep diagnostic matches out of the direct-import accuracy denominator. */
export function evaluateAnswer(expected: readonly string[], answer: ObservedResult) {
  if (answer.status === 'unsupported') {
    return { outcome: 'unsupported', evidence: null, accuracy: null, reason: answer.reason } as const
  }
  const accuracy = evaluatePackages(expected, answer.packages)
  if (answer.status === 'partial') {
    return { outcome: 'partial', evidence: answer.evidence, accuracy: null, diagnostic: accuracy, reason: answer.reason } as const
  }
  return { outcome: accuracy.exact ? 'passed' : 'failed', evidence: answer.evidence, accuracy } as const
}
