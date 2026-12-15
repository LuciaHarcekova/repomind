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
  const { primary, modes } = selectTools(files.tools === undefined ? [] : ['--tools', files.tools.join(',')])
  const versions = new Map(primary.map(({ id }) => {
    const versions = new Set(resources.runs.filter(r => r.tool === id).map(r => r.version))
    const [version] = versions
    if (!version || versions.size !== 1) throw new Error('Missing or inconsistent version for ' + id)
    return [id, version]
  }))
  function runs<T>(key: string) {
    const data = load<{ runs: (Run & T)[] }>(key)
    return (selection: typeof modes, change?: string) => selection.map(({ id, tool }) => {
      const matches = data.runs.filter(r => r.id === id && (!change || ('change' in r && r.change === change)))
      if (matches.length !== 1 || !matches[0].version || matches[0].version !== versions.get(tool.id))
        throw new Error('Missing, duplicate or inconsistent run for ' + key + ' ' + id)
      return matches[0]
    })
  }
  const lines = ['# Common benchmark results', '', resources.started + ' · TypeScript monorepo fixture · macOS', '',
    '| Probe | ' + modes.map(mode => mode.id === mode.tool.id
      ? mode.tool.name + ' ' + versions.get(mode.tool.id) : mode.label).join(' | ') + ' |',
    '| --- |' + ' --- |'.repeat(modes.length)]
  function row(name: string, values: string[]) {
    lines.push('| ' + name + ' | ' + values.join(' | ') + ' |' + ' — |'.repeat(modes.length - values.length))
  }
  for (const [label, key, unit] of [
    ['B01 Ready', 'readyMs', 'ms'], ['B02 Index', 'indexBytes', 'bytes'],
    ['B03 Peak RSS', 'peakRssBytes', 'bytes'], ['B04 CPU', 'cpuMs', 'ms'],
  ] as const) {
    row(label, primary.map(({ id }) => Math.round(resources.medians.find(m => m.tool === id)![key]) + ' ' + unit))
  }
  function probes(key: string) {
    const pair = runs<{ results: Probe[] }>(key)(primary)
    return (test: string, probe?: string) => pair.map(r => {
      const found = r.results.filter(p => p.test === test && p.probe === probe)
      if (found.length !== 1) throw new Error('Missing or duplicate probe ' + test)
      return describeProbe(found[0])
    })
  }
  const retrieval = probes('retrieval')
  labels.forEach((name, i) => {
    const test = 'B' + String(i + 5).padStart(2, '0')
    row(test + ' ' + name, retrieval(test))
  })
  const fresh = runs<{ edits: Record<string, Edit> | null }>('freshness')(modes)
  for (const phase of ['removal', 'restoration']) row('B14 ' + phase, fresh.map(r => describeEdit(r.edits?.[phase])))
  const changes = runs<{ edit?: Edit }>('changes')
  for (const change of ['B15-delete', 'B15-move', 'B16-branch', 'B17-edit'])
    row(change, changes(modes, change).map(r => describeEdit(r.edit)))
  type Answer = Score | { status: 'unsupported' | 'error' }
  const answer = (s: Answer) => 'exact' in s ? (s.exact ? 'Exact' : 'Mismatch') : s.status
  const offline = runs<{ sameTimestamp: boolean; initial: Answer; reopened: Answer; updated: Answer }>('offline')(modes)
  row('B18 Restart', offline.map(r => answer(r.reopened) + (r.sameTimestamp ? ', same timestamp' : ', timestamp changed')))
  row('B19 Offline initial / refresh', offline.map(r => [r.initial, r.updated].map(answer).join(' / ')))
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
  lines.push('', 'B01–B04 show medians of three starts. A dash means no separate measurement.',
    'Impact and calls provide indirect dependency evidence.',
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
