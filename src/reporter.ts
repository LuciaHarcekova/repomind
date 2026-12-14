import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { benchmark } from './benchmark-tools.ts'

export interface Batch {
  started: string
  machine: { platform: string; release: string; arch: string; cpu?: string; node: string }
  repetitions: number
  runs: Awaited<ReturnType<typeof benchmark>>[]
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

export function renderReport({ started, machine, repetitions, runs }: Batch) {
  const lines = [
    '# Workspace dependency benchmark', '',
    started + ' · ' + [machine.platform, machine.release, machine.arch, machine.cpu, 'Node ' + machine.node].filter(Boolean).join(' · '), '',
    'Exact counts compare returned packages with the expected direct importers. Only direct import queries can pass. Impact and call results are partial evidence.', '',
    'Ready time includes startup and indexing. Query medians require all repetitions. Bytes are the mean response size across completed queries.', '',
  ]
  lines.push('## Exact package sets', '',
    '| Operation | Original | Import without a call |', '| --- | ---: | ---: |')
  for (const id of new Set(runs.map(r => r.id))) {
    const score = (variant: string) => {
      const run = runs.find(r => r.id === id && r.variant === variant)
      if (!run) return 'Untested'
      if ('error' in run) return 'Error'
      const attempts = run.results.flatMap(r => r.attempts)
      const completed = attempts.filter(a => 'exact' in a)
      if (completed.length !== run.results.length * repetitions)
        return attempts.some(a => a.status === 'error') ? 'Error' : 'Incomplete'
      return completed.filter(a => a.exact).length + '/' + completed.length
    }
    lines.push(row(labels[id] ?? id, score('original'), score('no-call')))
  }
  lines.push('')
  for (const variant of ['original', 'no-call'] as const) {
    const group = runs.filter(r => r.variant === variant)
    if (!group.length) continue
    const hashes = new Set(group.flatMap(r => 'fixtureSha256' in r ? [r.fixtureSha256] : []))
    lines.push(variant === 'original' ? '## Original fixture' : '## Import without a call', '')
    if (variant === 'no-call') lines.push('Database reads `normalize.name` without calling `normalize`. Its import stays in place.', '')
    if (hashes.size > 1) lines.push('**Warning — fixture hashes differ. Avoid comparing these runs.**', '')
    for (const hash of hashes) lines.push('Fixture SHA-256 `' + hash + '`', '')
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
