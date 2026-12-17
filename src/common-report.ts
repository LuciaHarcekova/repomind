import { benchmarkSupport, type BenchmarkId, type Profile } from './benchmark-capabilities.ts'
import { selectTools } from './tool-selection.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

type Score = { exact: boolean }
type Edit = { status: string; recoveryMs: number | null }
type Run = { id: string; version: string }
type Probe = { test: string; probe?: string; score?: Score; fullBody?: boolean; repeats?: { score: Score }[]; medianMs?: number }
type Resource = { tool: string; readyMs: number; indexBytes: number; peakRssBytes: number; cpuMs: number }
const labels = ['Function', 'Direct', 'Transitive', 'Reverse', 'Affected files', 'Affected apps',
  'Full source', 'Repeat median', 'Related function']

export function describeProbe(p: Probe) {
  if (p.test === 'B11' && typeof p.fullBody === 'boolean') return p.fullBody ? 'Complete' : 'Incomplete'
  if (p.test === 'B12' && p.repeats?.length && typeof p.medianMs === 'number') {
    const correct = p.repeats.filter(r => r.score.exact).length
    return p.medianMs.toFixed(2) + ' ms (' + correct + '/' + p.repeats.length + ' exact)'
  }
  if (typeof p.score?.exact !== 'boolean') throw new Error('Missing score for ' + p.test)
  return p.score.exact ? 'Exact' : 'Mismatch'
}

export function describeEdit(edit?: Edit) {
  if (!edit) return 'Unscored (baseline)'
  if (edit.status === 'unscored') return 'Unscored (removal unseen)'
  return edit.status + (edit.recoveryMs === null ? '' : ' ' + Math.round(edit.recoveryMs) + ' ms')
}

export function commonReport(path: string) {
  const files = JSON.parse(readFileSync(path, 'utf8'))
  function load<T>(key: string): T {
    if (!files[key]) throw new Error('Missing suite output for ' + key)
    return JSON.parse(readFileSync(files[key], 'utf8'))
  }
  const resources = load<{ started: string; medians: Resource[]; runs: { tool: string; version: string }[] }>('resources')
  type Mode = { id: string; tool: string; label: string; version: string; profile: Profile }
  function legacyModes(): Mode[] {
    const ids = files.tools ?? [...new Set(resources.runs.map(r => r.tool))]
    return selectTools(['--tools', ids.join(',')]).modes.map(({ id, tool, label, profile }) => ({
      id, tool: tool.id, label, profile, version: resources.runs.find(r => r.tool === tool.id)?.version ?? '',
    }))
  }
  const modes: Mode[] = files.modes ?? legacyModes()
  if (!modes.length || new Set(modes.map(m => m.id)).size !== modes.length)
    throw new Error('Empty or duplicate report modes')
  const versions = new Map<string, string>()
  for (const { id, tool, label, version, profile } of modes) {
    if (!id || !tool || !label || !profile || !version || (versions.has(tool) && versions.get(tool) !== version))
      throw new Error('Missing or inconsistent mode metadata for ' + id)
    versions.set(tool, version)
  }
  for (const r of resources.runs) {
    if (versions.has(r.tool) && versions.get(r.tool) !== r.version)
      throw new Error('Inconsistent resource version for ' + r.tool)
  }

  function one<T>(matches: T[], name: string) {
    if (matches.length !== 1) throw new Error((matches.length ? 'Duplicate ' : 'Missing ') + name)
    return matches[0]
  }
  function runs<T>(key: string) {
    const data = load<{ runs: (Run & T)[] }>(key)
    return (mode: Mode, change?: string) => {
      const result = one(data.runs.filter(r => r.id === mode.id && (!change || ('change' in r && r.change === change))),
        key + ' run for ' + mode.id + (change ? ' ' + change : ''))
      if (result.version !== mode.version) throw new Error('Inconsistent version for ' + mode.id)
      return result
    }
  }

  const lines = ['# B01–B25 results on the synthetic TypeScript fixture', '', resources.started + ' · TypeScript monorepo fixture · macOS', '']
  function tableRow(name: string, cells: string[]) {
    const clean = cells.map(cell => cell.replaceAll('|', '\|').replace(/[\r\n]+/g, ' '))
    lines.push('| ' + name + ' | ' + clean.join(' | ') + ' |')
  }
  tableRow('Probe', modes.map(m => m.label + ' ' + m.version))
  tableRow('---', modes.map(() => '---'))
  function row(name: string, measure: (mode: Mode) => string) {
    const test = name.slice(0, 3) as BenchmarkId
    tableRow(name, modes.map(mode => {
      const support = benchmarkSupport(test, mode.profile)
      if (support.status === 'unsupported') return 'Unsupported'
      const value = measure(mode)
      return support.status === 'partial' ? value + ' (partial evidence)' : value
    }))
  }
  for (const [label, key, unit] of [
    ['B01 Ready', 'readyMs', 'ms'], ['B02 Index', 'indexBytes', 'bytes'],
    ['B03 Peak RSS', 'peakRssBytes', 'bytes'], ['B04 CPU', 'cpuMs', 'ms'],
  ] as const) {
    row(label, mode => {
      if (!resources.runs.some(run => run.tool === mode.tool))
        throw new Error('Missing resource run for ' + mode.tool)
      const measurement = one(resources.medians.filter(m => m.tool === mode.tool), 'resource median for ' + mode.tool)[key]
      if (!Number.isFinite(measurement)) throw new Error('Missing ' + key + ' for ' + mode.tool)
      return Math.round(measurement) + ' ' + unit
    })
  }
  function probes(key: string) {
    const run = runs<{ results: Probe[] }>(key)
    return (test: string, probe?: string) => (mode: Mode) => {
      const found = run(mode).results.filter(p => p.test === test && p.probe === probe)
      return describeProbe(one(found, 'probe ' + test + ' ' + (probe ?? '') + ' for ' + mode.id))
    }
  }
  const retrieval = probes('retrieval')
  labels.forEach((name, i) => {
    const test = 'B' + String(i + 5).padStart(2, '0')
    row(test + ' ' + name, retrieval(test))
  })
  const fresh = runs<{ edits: Record<string, Edit> | null }>('freshness')
  for (const phase of ['removal', 'restoration']) row('B14 ' + phase, mode => {
    const { edits } = fresh(mode)
    if (edits !== null && !edits?.[phase]) throw new Error('Missing ' + phase + ' for ' + mode.id)
    return describeEdit(edits?.[phase])
  })
  const changes = runs<{ edit: Edit | null }>('changes')
  for (const change of ['B15-delete', 'B15-move', 'B16-branch', 'B17-edit'])
    row(change, mode => {
      const { edit } = changes(mode, change)
      if (edit === undefined) throw new Error('Missing ' + change + ' for ' + mode.id)
      return describeEdit(edit ?? undefined)
    })
  type Answer = Score | { status: 'unsupported' | 'error' | 'stale' }
  function answer(s: Answer, id: string) {
    if (s && 'exact' in s && typeof s.exact === 'boolean') return s.exact ? 'Exact' : 'Mismatch'
    if (s && 'status' in s && (s.status === 'unsupported' || s.status === 'error' || s.status === 'stale')) return s.status
    throw new Error('Missing offline answer for ' + id)
  }
  const offline = runs<{ sameTimestamp: boolean; initial: Answer; reopened: Answer; updated: Answer }>('offline')
  row('B18 Restart', mode => {
    const r = offline(mode)
    if (typeof r.sameTimestamp !== 'boolean') throw new Error('Missing restart timestamp comparison for ' + mode.id)
    return answer(r.reopened, mode.id) + (r.sameTimestamp ? ', same timestamp' : ', timestamp changed')
  })
  row('B19 Offline initial / refresh', mode => {
    const r = offline(mode)
    return [r.initial, r.updated].map(value => answer(value, mode.id)).join(' / ')
  })
  const boundaries = probes('boundaries')
  const descriptions: Record<string, string> = {
    'foreign definition': 'Sibling definition hidden', 'cross.ts': 'Cross-repository edge',
    'left.ts': 'Cycle left → right', 'right.ts': 'Cycle right → left',
    'alias.ts': 'Path alias', 'dynamic.ts': 'Dynamic import', 'index.ts': 'Workspace links',
    'ignored definition': 'Ignored definition hidden',
  }
  for (const [test, names] of Object.entries({
    B20: ['neighbor control', 'local control', 'foreign definition', 'cross.ts'],
    B21: ['left.ts', 'right.ts'], B22: ['alias.ts'], B23: ['dynamic.ts'],
    B24: ['index.ts'], B25: ['ignored definition'],
  })) for (const name of names) row(test + ' ' + (descriptions[name] ?? name), boundaries(test, name))
  lines.push('', 'B01–B04 show medians of three starts. Unsupported means the selected mode lacks a required operation.',
    'Partial evidence includes impact, calls and applications inferred from file paths.',
    'B25 checks symbol visibility only. See `docs/common-benchmarks.md` for methods and limitations.', '')
  return lines.join('\n')
}

if (import.meta.main) {
  const path = process.argv[2]
  if (!path) throw new Error('Provide the suite manifest path')
  const output = join(dirname(path), 'report.md')
  writeFileSync(output, commonReport(path))
  console.log(output)
}
