import { join, sep } from 'node:path'
import { tokenSaveTool } from '../tool-config.ts'
import { runCli } from '../clients/cli-client.ts'
import { connectMcp } from '../clients/mcp-client.ts'
import type { PersistentAdapter } from './benchmark-adapter.ts'
import { workspacePackages } from './workspace-packages.ts'

const reason = 'Affected symbols are indirect evidence of imports.'
type Adapter = PersistentAdapter & {
  lookup(name: string): Promise<{ files: string[]; qualified?: string; responseBytes: number }>
  body(id: string): Promise<{ snippets: { file: string; code: string }[]; responseBytes: number }>
  affected(file: string, depth: number): Promise<{ files: string[]; responseBytes: number }>
}

export function tokenSave(): Adapter {
  let config: Parameters<typeof runCli>[0]
  let session: Awaited<ReturnType<typeof connectMcp>> | undefined
  let packages: ReturnType<typeof workspacePackages>
  let available = false
  async function request(name: string, args = {}) {
    if (!session) throw new Error('TokenSave session unavailable')
    const { result } = await session.callTool('tokensave_' + name, args)
    if (result.isError || !Array.isArray(result.content) || result.content[0]?.type !== 'text')
      throw new Error('Invalid TokenSave result for ' + name)
    const text = result.content[0].text
    const data = JSON.parse(text)
    if (data.error || data.truncated) throw new Error('Incomplete TokenSave result for ' + name)
    return { data, responseBytes: Buffer.byteLength(text) }
  }
  return {
    id: tokenSaveTool.id,
    async initialize({ root, cacheDir }) {
      config = { command: tokenSaveTool.command, cwd: root, env: { HOME: cacheDir, TOKENSAVE_TELEMETRY: 'off' } }
      packages = workspacePackages(root)
      const { stdout } = await runCli({ ...config, args: ['--version'] })
      if (stdout.trim() !== 'tokensave ' + tokenSaveTool.version) throw new Error('Unexpected TokenSave version')
    },
    async index() {
      await runCli({ ...config, args: ['init', '--no-git-hook', '.'] })
      await this.restart()
      return { version: tokenSaveTool.version }
    },
    async restart() {
      await this.dispose()
      session = await connectMcp({ ...config, args: ['serve'] })
      const discovery = await session.callTool('tokensave_more', { area: 'all' })
      if (discovery.result.isError) throw new Error('TokenSave discovery failed')
      const tools = await session.listTools()
      available = tools.some(t => t.name === 'tokensave_diff_context' &&
        t.inputSchema.properties?.files && t.inputSchema.properties?.depth)
      await this.indexedAt()
    },
    async indexedAt() {
      const { data } = await request('status')
      if (data.project_root !== config.cwd || data.last_full_index_version !== tokenSaveTool.version ||
        !Number.isFinite(data.last_updated) || !data.file_count) throw new Error('Unexpected TokenSave index')
      return String(data.last_updated)
    },
    async refresh() {
      await runCli({ ...config, args: ['sync', '.'] })
    },
    async capabilities() {
      return { 'direct-importers': available ? { status: 'partial', evidence: 'impact', reason }
        : { status: 'unsupported', reason: 'Missing tokensave_diff_context schema' } }
    },
    async affected(file, depth) {
      const { data, responseBytes } = await request('diff_context', { files: [file], depth })
      const symbols = data.impacted_symbols
      if (!data.changed_files?.includes(file) || !Array.isArray(symbols) ||
        symbols.length !== data.impacted_symbols_count || symbols.some(s => typeof s.file !== 'string'))
        throw new Error('Invalid TokenSave impact response')
      return { files: [...new Set<string>(symbols.map(s => s.file))].filter(f => f !== file), responseBytes }
    },
    async query(task) {
      const pkg = packages.find(p => p.name === task.packageName)
      if (!pkg || typeof pkg.entry !== 'string' || !join(pkg.dir, pkg.entry).startsWith(pkg.dir + sep))
        return { status: 'unsupported', reason: 'Requires a single workspace export' }
      const { files, responseBytes } = await this.affected(join(pkg.dir, pkg.entry), 1)
      const names = packages.filter(p => p !== pkg && files.some(f => f.startsWith(p.dir + sep))).map(p => p.name)
      return { status: 'partial', packages: names, responseBytes, reason }
    },
    async lookup(name) {
      const { data, responseBytes } = await request('search', { query: name, format: 'json', ids: true })
      // Empty searches can include a sibling-project hint around the results.
      const results = Array.isArray(data) ? data : data.results
      if (!Array.isArray(results)) throw new Error('Invalid TokenSave search response')
      const hits = results.filter(h => h.kind === 'function' && h.name === name)
      if (hits.some(h => typeof h.file !== 'string' || typeof h.id !== 'string')) throw new Error('Invalid symbol')
      return { files: hits.map(h => h.file), qualified: hits.length === 1 ? hits[0].id : undefined, responseBytes }
    },
    async body(id) {
      const { data, responseBytes } = await request('body', { node_id: id, format: 'json' })
      const match = data.matches?.[0]
      if (match?.id !== id || typeof match.body !== 'string' || typeof match.file !== 'string')
        throw new Error('Invalid TokenSave body')
      return { snippets: [{ file: match.file, code: match.body }], responseBytes }
    },
    async dispose() {
      available = false
      await session?.close()
      session = undefined
    },
  }
}
