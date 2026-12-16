import { codeGraph } from './adapters/codegraph.ts'
import { codeScale } from './adapters/codescale.ts'
import { codeGraphMcp } from './adapters/codegraph-mcp.ts'
import { dependencyCruiser } from './adapters/dependency-cruiser.ts'
import { join } from 'node:path'
import { tokenSave } from './adapters/tokensave.ts'
import type { Workspace } from './adapters/benchmark-adapter.ts'
import { codebaseIndex } from './adapters/codebase-index.ts'
import { codebaseMemory } from './adapters/codebase-memory.ts'
import { profiles } from './benchmark-capabilities.ts'
import { graphTool, scaleTool, callsId, graphMcpTool, cruiserTool, indexTool, memoryTool, tokenSaveTool } from './tool-config.ts'

export const primaryModes = [
  {
    id: indexTool.id, tool: indexTool, label: indexTool.name + ' · Impact',
    profile: profiles[indexTool.id],
    create: () => ({ profile: profiles[indexTool.id], kind: 'impact', adapter: codebaseIndex() } as const),
    storage: ({ root }: Workspace) => indexTool.storage(root),
    daemon: undefined,
  },
  {
    id: memoryTool.id, tool: memoryTool, label: memoryTool.name + ' · Imports',
    profile: profiles[memoryTool.id],
    create: () => ({ profile: profiles[memoryTool.id], kind: 'imports', adapter: codebaseMemory() } as const),
    storage: ({ cacheDir }: Workspace) => memoryTool.storage(cacheDir),
    daemon: memoryTool.command,
  },
  {
    id: tokenSaveTool.id, tool: tokenSaveTool, label: tokenSaveTool.name + ' · Impact',
    profile: profiles[tokenSaveTool.id],
    create: () => ({ profile: profiles[tokenSaveTool.id], kind: 'impact', provider: 'tokensave', adapter: tokenSave() } as const),
    storage: ({ root }: Workspace) => join(root, '.tokensave'),
    daemon: undefined,
  },
  {
    id: cruiserTool.id, tool: cruiserTool, label: cruiserTool.name + ' · CLI snapshot',
    profile: profiles[cruiserTool.id],
    create: () => ({ profile: profiles[cruiserTool.id], kind: 'imports', snapshot: true, adapter: dependencyCruiser() } as const),
    storage: undefined, daemon: undefined,
  },
  {
    id: graphMcpTool.id, tool: graphMcpTool, label: graphMcpTool.name + ' · Dependents',
    profile: profiles[graphMcpTool.id],
    create: () => ({ profile: profiles[graphMcpTool.id], kind: 'impact', provider: 'codegraph-mcp', adapter: codeGraphMcp() } as const),
    storage: ({ root }: Workspace) => join(root, '.codegraph'),
    daemon: graphMcpTool.daemon,
  },
  {
    id: scaleTool.id, tool: scaleTool, label: scaleTool.name + ' · Symbols',
    profile: profiles[scaleTool.id],
    create: () => ({ profile: profiles[scaleTool.id], kind: 'symbols', adapter: codeScale() } as const),
    storage: ({ cacheDir }: Workspace) => join(cacheDir, 'codescale'), daemon: undefined,
  },
  {
    id: graphTool.id, tool: graphTool, label: 'CodeGraph · Structural symbols',
    profile: profiles[graphTool.id],
    create: () => ({ profile: profiles[graphTool.id], kind: 'symbols', adapter: codeGraph() } as const),
    storage: undefined, daemon: undefined,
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
