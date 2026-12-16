import { join } from 'node:path'
import { connectMcp } from '../clients/mcp-client.ts'
import { scaleTool } from '../tool-config.ts'
import type { Workspace } from './benchmark-adapter.ts'

const unsupported = { status: 'unsupported', reason: 'CodeScale exposes no direct importer query' } as const

export function codeScale() {
  let session: Awaited<ReturnType<typeof connectMcp>>
  let root: string
  let repo: string
  async function call(name: string, args: Record<string, unknown>) {
    const { result } = await session.callTool(name, args)
    const content = result.content
    if (result.isError || !Array.isArray(content) || content[0]?.type !== 'text')
      throw new Error('Invalid CodeScale response for ' + name + ': ' + JSON.stringify(content))
    const payload = content[0].text
    return { data: JSON.parse(payload), responseBytes: Buffer.byteLength(payload) }
  }
  return {
    id: scaleTool.id,
    async initialize(workspace: Workspace) {
      root = workspace.root
      session = await connectMcp({ command: scaleTool.command, args: [], cwd: root,
        env: { CODE_INDEX_PATH: join(workspace.cacheDir, 'codescale') } })
    },
    async index() {
      const { data } = await call('index_folder', { path: root, use_ai_summaries: false })
      if (!data.success || typeof data.repo !== 'string') throw new Error('CodeScale indexing failed')
      repo = data.repo
      return { version: scaleTool.version }
    },
    async lookup(name: string) {
      const { data, responseBytes } = await call('search_symbols', { repo, query: name, kind: 'function' })
      if (data.result_count === 0 && data.results === null) return { files: [], qualified: undefined, responseBytes }
      if (!Array.isArray(data.results)) throw new Error('Invalid CodeScale search results')
      const exact = data.results.filter((r: { name: string }) => r.name === name)
      return { files: exact.map((r: { file: string }) => r.file) as string[],
        qualified: exact.length === 1 ? exact[0].id as string : undefined, responseBytes }
    },
    async body(id: string) {
      const { data, responseBytes } = await call('get_symbol', { repo, symbol_id: id })
      if (data.id !== id || typeof data.source !== 'string' || typeof data.file !== 'string')
        throw new Error('Invalid CodeScale symbol')
      return { snippets: [{ file: data.file as string, code: data.source as string }], responseBytes }
    },
    async capabilities() { return { 'direct-importers': unsupported } },
    async query() { return unsupported },
    async dispose() { await session?.close() },
  }
}
