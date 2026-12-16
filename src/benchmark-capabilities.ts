import { graphTool, scaleTool, callsId, graphMcpTool, cruiserTool, indexTool, memoryTool, tokenSaveTool } from './tool-config.ts'
import type { Capabilities, Evidence } from './types/capabilities.ts'

// Requirements describe how to attempt a probe. Correctness is scored after execution.
export const requirements = {
  B01: ['startup'],
  B02: ['storage'],
  B03: ['memory'],
  B04: ['cpu'],
  B05: ['symbol'],
  B06: ['dependencies'],
  B07: ['transitive'],
  B08: ['reverse'],
  B09: ['diff'],
  B10: ['diff', 'applicationPaths'],
  B11: ['symbol', 'snippet'],
  B12: ['symbol'],
  B13: ['symbol'],
  B14: ['direct-importers'],
  B15: ['direct-importers'],
  B16: ['direct-importers'],
  B17: ['direct-importers'],
  B18: ['direct-importers', 'restart', 'timestamp'],
  B19: ['direct-importers', 'refresh'],
  B20: ['symbol', 'dependencies'],
  B21: ['dependencies'],
  B22: ['dependencies'],
  B23: ['dependencies'],
  B24: ['dependencies'],
  B25: ['symbol'],
} as const

export type BenchmarkId = keyof typeof requirements
type Operation = typeof requirements[BenchmarkId][number]
type GraphOperation = 'dependencies' | 'transitive' | 'reverse' | 'direct-importers'
const shared = {
  startup: 'duration', storage: 'bytes', memory: 'bytes', cpu: 'cpu-time',
  symbol: 'symbol-path', diff: 'changed-paths', applicationPaths: 'derived-apps', snippet: 'source',
} as const
const persistence = { restart: 'reconnect', timestamp: 'index-time', refresh: 'manual-refresh' } as const

type Observations = typeof shared & typeof persistence
type Observation = Observations[keyof Observations]
export type Profile = Partial<{ snapshot: boolean } & Observations & Readonly<Record<GraphOperation, Evidence>>>

// Calls are a diagnostic query mode. Resource measurements belong to the primary mode.
export const profiles = {
  [indexTool.id]: {
    ...shared, ...persistence, 'direct-importers': 'impact',
    dependencies: 'impact', transitive: 'impact', reverse: 'impact',
  },
  [memoryTool.id]: {
    ...shared, ...persistence, 'direct-importers': 'imports',
    dependencies: 'imports', transitive: 'imports', reverse: 'imports',
  },
  [tokenSaveTool.id]: { ...shared, ...persistence, 'direct-importers': 'impact', reverse: 'impact' },
  [cruiserTool.id]: {
    startup: 'duration', memory: 'bytes', cpu: 'cpu-time', 'direct-importers': 'imports',
    dependencies: 'imports', reverse: 'imports', transitive: 'imports', refresh: 'manual-refresh', snapshot: true,
  },
  [graphMcpTool.id]: { ...shared, ...persistence, 'direct-importers': 'impact', reverse: 'impact' },
  [graphTool.id]: { startup: 'duration', memory: 'bytes', cpu: 'cpu-time', symbol: 'symbol-path', snippet: 'source' },
  [scaleTool.id]: { startup: 'duration', storage: 'bytes', memory: 'bytes', cpu: 'cpu-time',
    symbol: 'symbol-path', snippet: 'source' },
  [callsId]: { ...persistence, 'direct-importers': 'calls' },
} as const satisfies Record<string, Profile>

export function benchmarkSupport(id: BenchmarkId, profile: Profile, runtime?: Capabilities) {
  const missing: Operation[] = []
  const evidence: (Evidence | Observation)[] = []
  const reasons = new Set<string>()
  if (profile.snapshot && ['B14', 'B15', 'B16', 'B17'].includes(id))
    return { status: 'unsupported', evidence, missing, reasons: ['Static snapshot requires an explicit rescan'] } as const
  for (const operation of requirements[id]) {
    const support = operation === 'direct-importers' ? runtime?.['direct-importers'] : undefined
    if (support?.status === 'unsupported') {
      missing.push(operation)
      reasons.add(support.reason)
      continue
    }
    const declared = profile[operation]
    if (!declared) {
      missing.push(operation)
      reasons.add('Missing operation ' + operation)
      continue
    }
    const value = support?.evidence ?? declared
    evidence.push(value)
    if (support?.status === 'partial') reasons.add(support.reason)
    else if (value === 'calls' || value === 'impact' || value === 'manifest')
      reasons.add(value + ' provides indirect import evidence')
    else if (value === 'derived-apps') reasons.add('Applications inferred from affected file paths')
  }
  const status = missing.length ? 'unsupported' : reasons.size ? 'partial' : 'supported'
  return { status, evidence, missing, reasons: [...reasons] } as const
}
