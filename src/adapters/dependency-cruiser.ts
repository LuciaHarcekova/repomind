import { writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { runCli } from '../clients/cli-client.ts'
import { cruiserTool } from '../tool-config.ts'
import type { BenchmarkAdapter, Workspace } from './benchmark-adapter.ts'
import { workspacePackages } from './workspace-packages.ts'

type Graph = Map<string, Set<string>>
function connect(graph: Graph, from: string, to: string) {
  if (!graph.has(from)) graph.set(from, new Set())
  graph.get(from)!.add(to)
}

export function parseGraph(text: string) {
  const { modules } = JSON.parse(text)
  if (!Array.isArray(modules) || !modules.length) throw new Error('Empty Dependency Cruiser graph')
  const forward: Graph = new Map(), reverse: Graph = new Map()
  const unresolved: { source: string; specifier: string }[] = []
  for (const { source, dependencies } of modules) {
    if (typeof source !== 'string' || !Array.isArray(dependencies)) throw new Error('Invalid module')
    for (const edge of dependencies) {
      if (typeof edge.couldNotResolve !== 'boolean' || typeof edge.resolved !== 'string' ||
          typeof edge.module !== 'string') throw new Error('Invalid dependency')
      if (edge.couldNotResolve) {
        unresolved.push({ source, specifier: edge.module })
        continue
      }
      connect(forward, source, edge.resolved)
      connect(reverse, edge.resolved, source)
    }
  }
  return { forward, reverse, unresolved }
}

type Adapter = BenchmarkAdapter & {
  refresh(): Promise<void>
  paths(target: string, depth: number, reverse: boolean): { files: string[]; responseBytes: number }
}

export function dependencyCruiser(): Adapter {
  let workspace: Workspace
  let packages: ReturnType<typeof workspacePackages>
  let graph: ReturnType<typeof parseGraph> | undefined
  return {
    id: cruiserTool.id,
    async initialize(input) {
      workspace = input
      const { stdout } = await runCli({ command: cruiserTool.command, args: ['--version'], cwd: input.root })
      if (stdout.trim() !== cruiserTool.version) throw new Error('Unexpected Dependency Cruiser version')
    },
    async index() {
      await this.refresh()
      return { version: cruiserTool.version }
    },
    async refresh() {
      graph = undefined
      packages = workspacePackages(workspace.root)
      const config = join(workspace.cacheDir, 'depcruise.json')
      writeFileSync(config, JSON.stringify({ options: { tsConfig: { fileName: 'tsconfig.json' } } }))
      const { stdout } = await runCli({ command: cruiserTool.command, cwd: workspace.root,
        args: ['--config', config, '-T', 'json', ...packages.map(p => p.dir)] })
      graph = parseGraph(stdout)
    },
    async capabilities() {
      return { 'direct-importers': { status: 'supported', evidence: 'imports' } }
    },
    paths(target, depth, reverse) {
      if (!graph) throw new Error('Index first')
      const edges = reverse ? graph.reverse : graph.forward
      const seen = new Set([target])
      let files = [target]
      for (let hop = 0; hop < depth; hop++) {
        files = [...new Set(files.flatMap(file => [...(edges.get(file) ?? [])]))].filter(file => !seen.has(file))
        for (const file of files) seen.add(file)
      }
      return { files, responseBytes: Buffer.byteLength(JSON.stringify(files)) }
    },
    async query(task) {
      if (!graph) throw new Error('Index first')
      const target = packages.find(p => p.name === task.packageName)
      if (!target) return { status: 'unsupported', reason: 'Unknown workspace package' }
      const sources = new Set<string>()
      for (const [file, importers] of graph.reverse) {
        if (file.startsWith(target.dir + sep)) for (const source of importers) sources.add(source)
      }
      const names = packages.filter(p => p !== target && [...sources].some(f => f.startsWith(p.dir + sep))).map(p => p.name)
      const unresolved = graph.unresolved.filter(e => e.specifier === target.name || e.specifier.startsWith(target.name + '/'))
      const result = { packages: names, responseBytes: Buffer.byteLength(JSON.stringify(names)) }
      if (unresolved.length) return { ...result, status: 'partial',
        reason: 'Unresolved imports: ' + unresolved.map(e => e.source + ' → ' + e.specifier).join(', ') }
      return { ...result, status: 'ok' }
    },
    async dispose() { graph = undefined },
  }
}
