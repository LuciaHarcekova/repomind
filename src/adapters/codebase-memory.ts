import { callsId, memoryTool } from '../tool-config.ts'
import { join, resolve, sep } from 'node:path'
import { runCli } from '../clients/cli-client.ts'
import { connectMcp } from '../clients/mcp-client.ts'
import type { PersistentAdapter } from './benchmark-adapter.ts'
import { workspacePackages } from './workspace-packages.ts'

const command = memoryTool.command
const { version } = memoryTool
const callReason = 'Callers are candidates only. An import need not call the imported symbol.'

// CALLS is an explicit diagnostic mode, never a fallback for an empty IMPORTS query.
type RetrievalOperation = 'query_graph' | 'search_graph' | 'detect_changes' | 'get_code_snippet'
type RetrievalAdapter = PersistentAdapter & {
  retrieve(name: RetrievalOperation, args: Record<string, unknown>): Promise<{ data: Record<string, unknown>; responseBytes: number }>
}

export function codebaseMemory(edge: 'IMPORTS' | 'CALLS' = 'IMPORTS'): RetrievalAdapter {
  let session: Awaited<ReturnType<typeof connectMcp>> | undefined
  let packages: ReturnType<typeof workspacePackages>
  let project: string
  let root: string
  let home: string

  async function request(name: string, args: Record<string, unknown>) {
    if (!session) throw new Error('Initialize Codebase Memory first')
    const { result } = await session.callTool(name, args)
    if (result.isError || !Array.isArray(result.content) || result.content[0]?.type !== 'text')
      throw new Error('Invalid Codebase Memory response for ' + name)
    const text = result.content[0].text
    const data = JSON.parse(text)
    if (data.error) throw new Error(name + ': ' + data.error)
    return { data, responseBytes: Buffer.byteLength(text) }
  }

  return {
    id: edge === 'IMPORTS' ? memoryTool.id : callsId,
    async initialize(workspace) {
      root = resolve(workspace.root)
      packages = workspacePackages(root)
      home = resolve(workspace.cacheDir)
      const config = { command, cwd: root, env: { HOME: home, CBM_CACHE_DIR: memoryTool.storage(home) } }
      const { stdout, stderr } = await runCli({ ...config, args: ['--version'] })
      if ((stdout + stderr).trim() !== 'codebase-memory-mcp ' + version)
        throw new Error('Expected Codebase Memory MCP ' + version)
      session = await connectMcp({ ...config, args: ['--ui=false'] })
    },
    async index() {
      const { data } = await request('index_repository', { repo_path: root, async: false })
      if (!data.project || !data.nodes || data.parse_unusable_count !== 0)
        throw new Error('Incomplete Codebase Memory index')
      project = data.project
      await this.indexedAt()
      return { version }
    },
    async restart() {
      await this.dispose()
      session = await connectMcp({ command, cwd: root, args: ['--ui=false'],
        env: { HOME: home, CBM_CACHE_DIR: memoryTool.storage(home) } })
    },
    async refresh() {
      await this.index()
    },
    async indexedAt() {
      const { data: status } = await request('index_status', { project, format: 'json' })
      if (status.status !== 'ready' || status.root_path !== root || status.project !== project)
        throw new Error('Unexpected or unavailable Codebase Memory project')
      if (!status.indexed_at) throw new Error('Missing index timestamp')
      return status.indexed_at
    },
    async capabilities() {
      if (!session) throw new Error('Initialize Codebase Memory first')
      const tools = await session.listTools()
      const schema = tools.find(t => t.name === 'query_graph')?.inputSchema
      if (!['query', 'project', 'format'].every(key => schema?.properties?.[key]))
        return { 'direct-importers': { status: 'unsupported', reason: 'Missing query_graph schema' } }
      return { 'direct-importers': edge === 'CALLS'
        ? { status: 'partial', evidence: 'calls', reason: callReason } : { status: 'supported', evidence: 'imports' } }
    },
    async query(task) {
      const pkg = packages.find(p => p.name === task.packageName)
      if (!pkg || typeof pkg.entry !== 'string')
        return { status: 'unsupported', reason: 'Requires a single workspace export' }
      const target = join(pkg.dir, pkg.entry)
      if (!target.startsWith(pkg.dir + sep) || !/^[\w@./-]+$/.test(target))
        return { status: 'unsupported', reason: 'Unsupported export path' }
      const query = `MATCH (a)-[:${edge}]->(b) WHERE b.file_path = '${target}' RETURN a.file_path`
      const { data, responseBytes } = await request('query_graph', { project, query, format: 'json' })
      if (!Array.isArray(data.rows) || data.columns?.[0] !== 'a.file_path')
        throw new Error('Invalid graph rows')
      const names = new Set<string>()
      for (const row of data.rows) {
        if (!Array.isArray(row) || typeof row[0] !== 'string') throw new Error('Missing source path')
        const owner = packages.find(p => row[0].startsWith(p.dir + sep))
        if (owner && owner.name !== pkg.name) names.add(owner.name)
      }
      const result = { packages: [...names], responseBytes }
      if (data.has_more || data.truncated || data.total > data.rows.length)
        return { ...result, status: 'partial', reason: 'Incomplete graph response' }
      if (edge === 'CALLS') return { ...result, status: 'partial', reason: callReason }
      return { ...result, status: 'ok' }
    },
    retrieve(name, args) {
      return request(name, { ...args, project, format: 'json' })
    },
    async dispose() {
      await session?.close()
      session = undefined
    },
  }
}
