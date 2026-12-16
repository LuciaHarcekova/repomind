import { relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { connectMcp } from '../clients/mcp-client.ts'
import { graphTool } from '../tool-config.ts'
import type { Workspace } from './benchmark-adapter.ts'

const unsupported = { status: 'unsupported', reason: 'Symbol search mode has no direct importer query' } as const
type Hit = { symbol: { name: string; kind: string; location: { file: string; line: number } } }

export function codeGraph() {
  let workspace: Workspace
  let client: Awaited<ReturnType<typeof connectMcp>>
  async function call(name: string, args: Record<string, unknown>) {
    const { result } = await client.callTool('codegraph_' + name, args)
    const blocks = result.content
    if (result.isError || !Array.isArray(blocks) || blocks[0]?.type !== 'text') throw new Error('CodeGraph failed ' + name)
    const data = JSON.parse(blocks[0].text)
    if (data.error) throw new Error(data.error)
    return { data, responseBytes: Buffer.byteLength(blocks[0].text) }
  }
  return {
    id: graphTool.id,
    async initialize(input: Workspace) { workspace = input },
    async index() {
      client = await connectMcp({ command: graphTool.command, cwd: workspace.root, env: { HOME: workspace.cacheDir },
        args: ['--mcp', '--graph-only', '--workspace', workspace.root] })
      await call('symbol_search', { query: '__repomind_ready__' })
      return { version: graphTool.version }
    },
    async lookup(name: string) {
      const { data, responseBytes } = await call('symbol_search', { query: name })
      const hits: Hit[] = data.results.filter((hit: Hit) => hit.symbol.name === name && hit.symbol.kind === 'Function')
      return { files: hits.map(hit => relative(workspace.root, hit.symbol.location.file)), responseBytes,
        qualified: hits.length === 1 ? JSON.stringify(hits[0].symbol.location) : undefined }
    },
    async body(location: string) {
      const { file, line } = JSON.parse(location)
      const { data, responseBytes } = await call('get_detailed_symbol', { uri: pathToFileURL(file).href, line })
      if (typeof data.source !== 'string') throw new Error('Missing CodeGraph source')
      return { snippets: [{ file: relative(workspace.root, file), code: data.source }], responseBytes }
    },
    async capabilities() { return { 'direct-importers': unsupported } },
    async query() { return unsupported },
    async dispose() { await client?.close() },
  }
}
