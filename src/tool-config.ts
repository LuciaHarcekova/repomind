import { join, resolve } from 'node:path'

// Setup scripts and runtime checks share these pins.
export const indexTool = { id: 'codebase-index', name: 'Codebase Index', version: '2.1.3',
  storage: (root: string) => join(root, '.claude/cache/codebase-index'),
} as const
export const memoryTool = { id: 'codebase-memory', name: 'Codebase Memory', version: '0.13.0',
  command: resolve('.benchmark/cbm/codebase-memory-mcp'),
  storage: (home: string) => join(home, 'cbm'),
} as const
export const tokenSaveTool = { id: 'tokensave', name: 'TokenSave', version: '7.19.1',
  command: resolve('.benchmark/tokensave/tokensave'),
} as const
export const cruiserTool = { id: 'dependency-cruiser', name: 'Dependency Cruiser', version: '18.9.1',
  command: resolve('.benchmark/dependency-cruiser/node_modules/.bin/depcruise'),
} as const
export const graphMcpTool = { id: 'codegraph-mcp', name: 'CodeGraph MCP', version: '1.4.1',
  command: resolve('.benchmark/codegraph-mcp/node_modules/.bin/codegraph'),
  daemon: resolve('.benchmark/codegraph-mcp/node_modules/@colbymchenry/codegraph-darwin-arm64/node'),
} as const
export const scaleTool = { id: 'codescale', name: 'CodeScale MCP', version: 'be019f25f081',
  command: resolve('.benchmark/codescale/code-scale-mcp'),
} as const
export const graphTool = { id: 'codegraph', name: 'CodeGraph', version: '0.21.0',
  command: resolve('.benchmark/codegraph/codegraph-server'),
} as const
export const callsId = 'codebase-memory-calls'

if (import.meta.main) {
  const tool = [indexTool, memoryTool, tokenSaveTool, cruiserTool, graphMcpTool, scaleTool, graphTool].find(entry => entry.id === process.argv[2])
  if (!tool) throw new Error('Unknown tool ID')
  console.log(tool.version)
}
