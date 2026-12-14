import { existsSync, globSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { runCli } from '../clients/cli-client.ts'
import { connectMcp } from '../clients/mcp-client.ts'
import type { BenchmarkAdapter } from './benchmark-adapter.ts'

const version = '2.1.3'
const reason = 'One-hop impact includes calls and may miss imports without calls.'

function workspacePackages(root: string) {
  const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
  const patterns = read('package.json').workspaces
  if (!Array.isArray(patterns)) throw new Error('Expected npm workspace patterns')
  const files = globSync(patterns.map(p => p + '/package.json'), {
    cwd: root, exclude: ['**/node_modules/**'],
  })
  return files.map(file => {
    const { name, exports } = read(file)
    if (typeof name !== 'string') throw new Error('Missing package name in ' + file)
    return { dir: dirname(file), name, entry: exports }
  }).sort((a, b) => b.dir.length - a.dir.length)
}

export function codebaseIndex(): BenchmarkAdapter {
  const home = resolve('.benchmark/cbi')
  const env = { HOME: home, XDG_CACHE_HOME: home }
  const command = join(home, 'bin/codebase-index')
  let cwd: string
  let packages: ReturnType<typeof workspacePackages>
  let session: Awaited<ReturnType<typeof connectMcp>> | undefined
  let available = false

  async function request(name: string, args = {}) {
    if (!session) throw new Error('MCP session unavailable')
    const { result } = await session.callTool(name, args)
    if (result.isError || !Array.isArray(result.content) || result.content[0]?.type !== 'text')
      throw new Error('Invalid Codebase Index response for ' + name)
    const text = result.content[0].text
    const data = JSON.parse(text)
    if (data.error || data.tool !== name || !data.index?.exists || data.index.stale !== false)
      throw new Error('Missing, stale or invalid index for ' + name)
    return { data, responseBytes: Buffer.byteLength(text) }
  }

  return {
    id: 'codebase-index',
    async initialize(workspace) {
      cwd = resolve(workspace.root)
      if (existsSync(join(cwd, '.claude/cache/codebase-index')))
        throw new Error('Use a disposable workspace with no existing Codebase Index cache')
      packages = workspacePackages(cwd)
    },
    async index() {
      const { stdout } = await runCli({ command, cwd, env, args: ['--root', cwd, '--json', 'index'] })
      const stats = JSON.parse(stdout)
      if (stats.parse_failed !== 0 || !stats.indexed || !stats.symbols)
        throw new Error('Incomplete index. Check npm run setup:cbi. ' + stdout)
      session = await connectMcp({ command, cwd, env, args: ['mcp', '--root', cwd] })
      const { data } = await request('healthcheck')
      if (data.package_version !== version || data.root !== cwd ||
          data.index.path !== join(cwd, '.claude/cache/codebase-index/index.sqlite'))
        throw new Error('Unexpected Codebase Index version or workspace')
      return { version: data.package_version }
    },
    async capabilities() {
      if (!session) throw new Error('Index first')
      const tools = await session.listTools()
      const schema = tools.find(t => t.name === 'impact_of')?.inputSchema
      available = !!schema?.required?.includes('target') &&
        ['target', 'depth', 'direction'].every(key => schema.properties?.[key])
      return { 'direct-importers': available
        ? { status: 'partial', reason }
        : { status: 'unsupported', reason: 'Missing impact_of schema' } }
    },
    async query(task) {
      const pkg = packages.find(p => p.name === task.packageName)
      if (!available || !pkg || typeof pkg.entry !== 'string')
        return { status: 'unsupported', reason: 'Requires impact_of and a single workspace export' }
      const target = join(pkg.dir, pkg.entry)
      if (!target.startsWith(pkg.dir + sep) || !existsSync(join(cwd, target)))
        return { status: 'unsupported', reason: 'Missing workspace entry file' }
      const { data, responseBytes } = await request('impact_of', { target, depth: 1, direction: 'up' })
      if (data.target !== target || data.depth !== 1 || data.direction !== 'up' || !Array.isArray(data.nodes))
        throw new Error('Unexpected impact_of response')
      const names = new Set<string>()
      for (const node of data.nodes) {
        if (node.distance !== 1) continue
        const file = relative(cwd, resolve(cwd, node.path))
        const owner = packages.find(p => file.startsWith(p.dir + sep))
        if (owner && owner.name !== pkg.name) names.add(owner.name)
      }
      return { status: 'partial', reason, packages: [...names], responseBytes }
    },
    async dispose() {
      await session?.close()
      session = undefined
    },
  }
}
