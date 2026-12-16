import { join, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { graphMcpTool as tool } from '../tool-config.ts'
import { runCli } from '../clients/cli-client.ts'
import { connectMcp } from '../clients/mcp-client.ts'
import { StaleIndexError, type PersistentAdapter } from './benchmark-adapter.ts'
import { workspacePackages } from './workspace-packages.ts'

const reason = 'File dependents include symbol references and calls.'
type Adapter = PersistentAdapter & {
  lookup(name: string): Promise<{ files: string[]; qualified?: string; responseBytes: number }>
  body(file: string): Promise<{ snippets: { file: string; code: string }[]; responseBytes: number }>
  affected(file: string, depth: number): Promise<{ files: string[]; responseBytes: number }>
}

export function parseDependents(text: string, file: string) {
  const header = text.split('\n').find(line => line.startsWith('**' + file + '** — '))
  if (header?.endsWith('no other indexed file depends on it')) return []
  const match = header?.match(/used by (\d+) files?: (.+)$/)
  if (!match) throw new Error('Invalid CodeGraph file summary for ' + file)
  const files = match[2].split(', ')
  if (files.length !== Number(match[1]) || files.some(f => /^\+\d+ more$/.test(f)))
    throw new Error('Truncated CodeGraph dependents for ' + file)
  return files
}

export function codeGraphMcp(watch = true): Adapter {
  let session: Awaited<ReturnType<typeof connectMcp>> | undefined
  let config: Parameters<typeof runCli>[0]
  let packages: ReturnType<typeof workspacePackages>
  async function request(name: string, args: Record<string, unknown>) {
    if (!session) throw new Error('Start CodeGraph MCP first')
    const { result } = await session.callTool('codegraph_' + name, args)
    if (result.isError || !Array.isArray(result.content) || result.content[0]?.type !== 'text')
      throw new Error('Invalid CodeGraph MCP response for ' + name)
    const text: string = result.content[0].text
    const warning = text.split('\n').find(line =>
      /^(?:⚠.*(?:auto-sync is DISABLED|entries may be stale)|\(Note: .*pending index sync)/.test(line))
    if (warning) throw new StaleIndexError(warning)
    if (text.startsWith('Error:')) throw new Error(text)
    return { text, responseBytes: Buffer.byteLength(text) }
  }
  return {
    id: tool.id,
    async initialize({ root, cacheDir }) {
      packages = workspacePackages(root)
      config = { command: tool.command, cwd: root, env: { HOME: cacheDir, DO_NOT_TRACK: '1',
        CODEGRAPH_NO_UPDATE_CHECK: '1', CODEGRAPH_DAEMON_IDLE_TIMEOUT_MS: '100',
        CODEGRAPH_MCP_TOOLS: 'node,search,status' } }
    },
    async index() {
      await runCli({ ...config, args: ['init', '.'] })
      await this.restart()
      await this.indexedAt()
      return { version: tool.version }
    },
    async restart() {
      await this.dispose()
      session = await connectMcp({ ...config, args: ['serve', '--mcp', '--path', config.cwd, ...(watch ? [] : ['--no-watch'])] })
      const tools = await session.listTools()
      for (const [name, fields] of [['node', ['file', 'symbolsOnly']], ['search', ['query', 'kind']]] as const) {
        const schema = tools.find(t => t.name === 'codegraph_' + name)?.inputSchema
        if (!fields.every(key => schema?.properties?.[key])) throw new Error('Missing CodeGraph schema for ' + name)
      }
    },
    async indexedAt() {
      const { stdout } = await runCli({ ...config, args: ['status', '--json'] })
      const status = JSON.parse(stdout)
      if (!status.initialized || status.projectPath !== config.cwd || status.version !== tool.version ||
        !status.fileCount || !Number.isFinite(Date.parse(status.lastIndexed))) throw new Error('Unexpected CodeGraph index')
      return status.lastIndexed
    },
    async refresh() {
      await runCli({ ...config, args: ['sync', '.'] })
    },
    async capabilities() {
      return { 'direct-importers': { status: 'partial', evidence: 'impact', reason } }
    },
    async affected(file, depth) {
      let responseBytes = 0
      const seen = new Set([file])
      let frontier = [file]
      for (let hop = 0; hop < depth; hop++) {
        const next = []
        for (const target of frontier) {
          const result = await request('node', { file: target, symbolsOnly: true })
          responseBytes += result.responseBytes
          for (const path of parseDependents(result.text, target)) {
            if (seen.has(path)) continue
            seen.add(path)
            next.push(path)
          }
        }
        frontier = next
      }
      return { files: [...seen].slice(1), responseBytes }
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
      const { text, responseBytes } = await request('search', { query: name, kind: 'function' })
      if (!text.includes('**Search Results') && !text.includes('No results found'))
        throw new Error('Unexpected CodeGraph search response')
      const files = [...text.matchAll(/^\*\*(.+?)\*\* \(function\)\n(.+):\d+$/gm)]
        .filter(m => m[1] === name).map(m => m[2])
      return { files, qualified: files.length === 1 ? files[0] : undefined, responseBytes }
    },
    async body(file) {
      const { text, responseBytes } = await request('node', { file })
      if (!text.startsWith('**' + file + '**')) throw new Error('Unexpected CodeGraph source')
      const code = text.split('\n').filter(line => /^\d+\t/.test(line)).map(line => line.replace(/^\d+\t/, '')).join('\n')
      return { snippets: [{ file, code }], responseBytes }
    },
    async dispose() {
      if (!session) return
      await session.close()
      session = undefined
      // Allow the isolated daemon to exit before workspace cleanup or reconnection.
      await sleep(250)
    },
  }
}
