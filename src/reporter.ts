import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { scenarios } from '../benchmarks/correctness/scenarios.ts'
import type { benchmark } from './benchmark-tools.ts'

type WithVariant<T> = T extends unknown ? Omit<T, 'variant'> & { variant: string } : never
type Run = WithVariant<Awaited<ReturnType<typeof benchmark>>>

export interface Batch {
  started: string
  machine: { platform: string; release: string; arch: string; cpu?: string; node: string }
  repetitions: number
  runs: Run[]
}

const labels: Record<string, string> = {
  'codebase-index': 'Codebase Index · Impact',
  'codebase-memory': 'Codebase Memory · Imports',
  'codebase-memory-calls': 'Codebase Memory · Calls',
}

function row(...fields: (number | string)[]) {
  return '| ' + fields.map(v => String(v).replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ')).join(' | ') + ' |'
}

const short = (name: string) => name.replace(/^@fixture\//, '')

type Result = Extract<Run, { results: unknown }>['results'][number]

function average(values: (number | null)[]) {
  const defined = values.filter(v => v !== null)
  if (!defined.length) return '—'
  const mean = defined.reduce((sum, n) => sum + n, 0) / defined.length
  return (mean * 100).toFixed(1) + '% (' + defined.length + ')'
}

function summary(runs: Run[], repetitions: number) {
  const scores = [
    '## Accuracy and diagnostic matches', '',
    'Each scenario has equal weight. Parentheses show how many scenarios have a defined score. A dash means undefined. Empty sets can match exactly with undefined F1.', '',
    '| Operation | Evidence | Precision | Recall | F1 | Exact |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
  ]
  const coverage = [
    '## Capability coverage', '',
    'Counts describe planned queries. Direct and partial count completed answers. Missing includes queries blocked by startup errors.', '',
    '| Operation | Planned | Direct | Partial | Unsupported | Errors | Timeouts | Missing |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  const reliability = [
    '## Reliability', '',
    'Success measures execution, regardless of correctness. Consistency measures how often the most common answer recurs. Latency spans fully timed scenarios.', '',
    '| Operation | Successful executions | Error rate | Timeout rate | Consistency | Median query (ms) | Min–max (ms) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  for (const id of new Set(runs.map(run => run.id))) {
    const label = labels[id] ?? id
    const group = runs.filter(run => run.id === id)
    const results = group.flatMap(run => 'results' in run ? run.results : [])
    const planned = group.reduce((n, run) => n + ('results' in run ? run.results.length : 1) * repetitions, 0)
    const attempts = results.flatMap(r => r.attempts)
    const direct = attempts.filter(a => a.status === 'ok').length
    const partial = attempts.filter(a => a.status === 'partial').length
    const unsupported = attempts.filter(a => a.status === 'unsupported').length
    const errors = attempts.filter(a => a.status === 'error')
    const timeouts = errors.filter(a => a.timedOut).length
    coverage.push(row(label, planned, direct, partial, unsupported, errors.length - timeouts, timeouts, planned - attempts.length))

    const complete = results.filter(r => r.attempts.length === repetitions)
    for (const key of ['accuracy', 'diagnostic'] as const) {
      const sets = complete.map(r => r[key]).filter(s => s.exact.count > 0)
      if (!sets.length) continue
      scores.push(row(label, key === 'accuracy' ? 'Direct' : 'Partial',
        ...(['precision', 'recall', 'f1', 'exact'] as const).map(metric => average(sets.map(s => s[metric].mean)))))
    }

    const times = complete.flatMap(r => r.reliability.latency ? r.attempts.flatMap(a =>
      a.durationMs === null ? [] : [a.durationMs]) : []).sort((a, b) => a - b)
    const mid = Math.floor(times.length / 2)
    const median = times.length ? (times[mid] + times[times.length - mid - 1]) / 2 : null
    const supported = attempts.length - unsupported
    const rate = (n: number) => supported ? (100 * n / supported).toFixed(1) + '%' : '—'
    reliability.push(row(label, supported ? (direct + partial) + '/' + supported : '—',
      rate(errors.length - timeouts), rate(timeouts), average(complete.map(r => r.reliability.consistency)), median?.toFixed(2) ?? '—',
      times.length ? times[0].toFixed(2) + '–' + times[times.length - 1].toFixed(2) : '—'))
  }
  return [...scores, '', ...coverage, '', ...reliability, '']
}

function detail(operation: string, result: Result) {
  const lines = []
  for (const key of ['accuracy', 'diagnostic'] as const) {
    const scores = result[key]
    if (!scores.exact.count) continue
    const rate = (n: number | null) => n === null ? '—' : (100 * n).toFixed(1) + '%'
    const latency = result.reliability.latency
    lines.push(row(operation, key === 'accuracy' ? 'Direct' : 'Partial',
      rate(scores.precision.mean), rate(scores.recall.mean), rate(scores.f1.mean),
      rate(result.reliability.consistency), latency ? latency.rangeMs.toFixed(2) : '—'))
  }
  return lines
}

export function renderReport({ started, machine, repetitions, runs }: Batch) {
  const lines = [
    '# Workspace dependency benchmark', '',
    started + ' · ' + [machine.platform, machine.release, machine.arch, machine.cpu, 'Node ' + machine.node].filter(Boolean).join(' · '), '',
    'Exact counts compare returned packages with the expected direct importers. Only direct import queries can pass. Impact and call results are partial evidence.', '',
    'Ready time includes startup and indexing. Query medians require all repetitions. Bytes are the mean response size across completed queries.', '',
  ]
  const results = runs.flatMap(run => 'results' in run ? run.results : [])
  const scored = results.length > 0 && results.every(r => r.accuracy && r.diagnostic && r.reliability)
  if (scored) lines.push(...summary(runs, repetitions))
  const legacy = { original: 'Original fixture', 'no-call': 'Import without a call' }
  const names: Record<string, string> = { ...legacy, ...Object.fromEntries(
    Object.entries(scenarios).map(([id, scenario]) => [id, id + ' · ' + scenario.name])) }
  const variants = runs.every(r => r.variant in legacy)
    ? Object.keys(legacy) : [...new Set(runs.map(r => r.variant))]
  lines.push('## Exact package sets', '', row('Operation', ...variants), row('---', ...variants.map(() => '---:')))
  for (const id of new Set(runs.map(r => r.id))) {
    const score = (variant: string) => {
      const run = runs.find(r => r.id === id && r.variant === variant)
      if (!run) return 'Untested'
      if ('error' in run) return 'Error'
      const attempts = run.results.flatMap(r => r.attempts)
      const completed = attempts.filter(a => 'exact' in a)
      if (completed.length !== run.results.length * repetitions)
        return attempts.some(a => a.status === 'error') ? 'Error'
          : attempts.some(a => a.status === 'unsupported') ? 'Unsupported' : 'Incomplete'
      return completed.filter(a => a.exact).length + '/' + completed.length
    }
    lines.push(row(labels[id] ?? id, ...variants.map(score)))
  }
  lines.push('')
  for (const variant of variants) {
    const group = runs.filter(r => r.variant === variant)
    if (!group.length) continue
    const hashes = new Set(group.flatMap(r => 'fixtureSha256' in r ? [r.fixtureSha256] : []))
    lines.push('## ' + (names[variant] ?? variant), '')
    if (variant === 'no-call') lines.push('Database reads `normalize.name` without calling `normalize`. Its import stays in place.', '')
    if (hashes.size > 1) lines.push('**Warning — fixture hashes differ. Avoid comparing these runs.**', '')
    for (const hash of hashes) lines.push('Fixture SHA-256 `' + hash + '`', '')
    const details: string[] = []
    const notes = new Set<string>()
    lines.push('| Tool and operation | Version | Ready (ms) | Target | Exact | Median (ms) | Bytes | Missing | Extra | Status |',
      '| --- | --- | ---: | --- | ---: | ---: | ---: | --- | --- | --- |')
    for (const run of group) {
      const label = labels[run.id] ?? run.id
      if ('error' in run) {
        lines.push(row(label, '—', '—', '—', '—', '—', '—', '—', '—', 'error'))
        notes.add(label + ' — ' + run.error)
        continue
      }
      for (const result of run.results) {
        if (scored && result.attempts.length === repetitions) details.push(...detail(label, result))
        const completed = result.attempts.filter(a => 'exact' in a)
        const names = (key: 'missing' | 'extra') => completed.length
          ? [...new Set(completed.flatMap(a => a[key]))].map(short).join(', ') || 'None' : '—'
        const bytes = completed.reduce((sum, a) => sum + a.responseBytes, 0)
        const exact = completed.filter(a => a.exact).length
        const status = result.attempts.length !== repetitions ? 'incomplete' : result.status
        lines.push(row(label, run.version, run.readyMs.toFixed(1), short(result.target),
          completed.length ? exact + '/' + repetitions : '—', result.medianMs?.toFixed(2) ?? '—',
          completed.length ? Math.round(bytes / completed.length) : '—', names('missing'), names('extra'), status))
        for (const a of result.attempts) {
          if ('error' in a) notes.add(label + ' · ' + short(result.target) + ' — ' + a.error)
          if ('reason' in a) notes.add(label + ' — ' + a.reason)
        }
      }
    }
    lines.push('')
    if (details.length) lines.push(
      '| Operation | Evidence | Precision | Recall | F1 | Consistency | Range (ms) |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: |', ...details, '')
    for (const note of notes) lines.push('- ' + note.replace(/[\r\n]+/g, ' '))
    lines.push('')
  }
  lines.push('Missing and extra columns list distinct packages across completed attempts. Each mode uses a separate fresh index.', '')
  return lines.join('\n')
}

export function writeReport(file: string) {
  if (!file.endsWith('.json')) throw new Error('Expected a benchmark JSON file')
  const output = file.slice(0, -5) + '.md'
  const batch = JSON.parse(readFileSync(file, 'utf8'))
  if (!batch.runs?.length || !batch.machine || !batch.repetitions) throw new Error('Invalid benchmark batch')
  writeFileSync(output, renderReport(batch))
  return output
}

if (import.meta.main) {
  const dir = '.benchmark/results'
  const latest = process.argv[2] ?? join(dir, readdirSync(dir).filter(f => f.endsWith('.json')).sort().at(-1) ?? '')
  console.log(writeReport(latest))
}
