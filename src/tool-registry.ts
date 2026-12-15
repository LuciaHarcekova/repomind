import type { Workspace } from './adapters/benchmark-adapter.ts'
import { codebaseIndex } from './adapters/codebase-index.ts'
import { codebaseMemory } from './adapters/codebase-memory.ts'
import { profiles } from './benchmark-capabilities.ts'
import { callsId, indexTool, memoryTool } from './tool-config.ts'

export const primaryModes = [
  {
    id: indexTool.id, tool: indexTool, label: indexTool.name + ' · Impact',
    profile: profiles[indexTool.id],
    create: () => ({ kind: 'impact', adapter: codebaseIndex() } as const),
    storage: ({ root }: Workspace) => indexTool.storage(root),
    daemon: undefined,
  },
  {
    id: memoryTool.id, tool: memoryTool, label: memoryTool.name + ' · Imports',
    profile: profiles[memoryTool.id],
    create: () => ({ kind: 'imports', adapter: codebaseMemory() } as const),
    storage: ({ cacheDir }: Workspace) => memoryTool.storage(cacheDir),
    daemon: memoryTool.command,
  },
] as const

export const modes = [
  ...primaryModes,
  {
    id: callsId, tool: memoryTool, label: memoryTool.name + ' · Calls',
    profile: profiles[callsId],
    create: () => ({ kind: 'calls', adapter: codebaseMemory('CALLS') } as const),
  },
] as const

export type PrimaryMode = typeof primaryModes[number]
