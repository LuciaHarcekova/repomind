import { benchmarkSupport } from './benchmark-capabilities.ts'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { withAdapter } from './adapters/benchmark-adapter.ts'
import type { PrimaryMode } from './tool-registry.ts'
import { selectTools } from './tool-selection.ts'
import { groundTruth } from './ground-truth.ts'
import { evaluatePackages } from './evaluator.ts'
import { measure } from './clients/process.ts'

export type Tool = ReturnType<PrimaryMode['create']>

const shared = 'packages/shared/index.ts'
const database = 'packages/database/index.ts'
const desktop = 'apps/desktop/index.ts'
const source = (root: string, file: string) => readFileSync(join(root, file), 'utf8')

// The fixture has one entry file per package. Use relative imports for both tools.
function prepare(root: string) {
  const git = (...args: string[]) => execFileSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=RepoMind', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgSign=false', ...args,
  ], { cwd: root, env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' })
  git('init', '-q', '-b', 'main')
  for (const file of [desktop, 'apps/web/index.ts', database, 'packages/components/index.ts']) {
    const prefix = file.startsWith('apps/') ? '../../packages/' : '../'
    writeFileSync(join(root, file), source(root, file).replaceAll(/@fixture\/(\w+)/g, prefix + '$1/index.ts'))
  }
  git('add', '.')
  git('commit', '-qm', 'Fixture baseline')
  writeFileSync(join(root, database), source(root, database).replace('Desktop', 'Updated'))
  if (git('diff', '--name-only').trim() !== database) throw new Error('Unexpected fixture diff')
}

function rows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some(v => !v || typeof v !== 'object')) throw new Error('Invalid MCP rows')
  return value
}
function text(value: unknown) {
  if (typeof value !== 'string') throw new Error('Missing MCP field')
  return value
}

type SearchTool = Exclude<Tool, { snapshot: true }>
export async function lookup(tool: SearchTool, name: string) {
  if (tool.kind === 'symbols') return tool.adapter.lookup(name)
  if (tool.kind === 'impact') {
    if ('lookup' in tool.adapter) return tool.adapter.lookup(name)
    const { data, responseBytes } = await tool.adapter.retrieve('find_symbol', { name, exact: true })
    return { files: rows(data.symbols).map(s => text(s.path)), responseBytes }
  }
  const { data, responseBytes } = await tool.adapter.retrieve('search_graph', { name_pattern: '^' + name + '$', label: 'Function' })
  const groups = rows(data.groups)
  return { files: groups.map(g => text(g.file)), responseBytes,
    qualified: groups.length === 1 ? text(groups[0].qn_prefix) + '.' + name : undefined }
}

async function snippet(tool: SearchTool, name: string, root: string, qualified?: string) {
  if (tool.kind === 'symbols') {
    if (!qualified) throw new Error('No unique symbol for source retrieval')
    return tool.adapter.body(qualified)
  }
  if (tool.kind === 'impact') {
    if ('body' in tool.adapter) {
      if (!qualified) throw new Error('No unique symbol for source retrieval')
      return tool.adapter.body(qualified)
    }
    const { data, responseBytes } = await tool.adapter.retrieve('search_code', { query: name, limit: 3, raw: true })
    return { snippets: rows(data.results).map(r => ({ file: text(r.path), code: text(r.snippet) })), responseBytes }
  }
  if (!qualified) throw new Error('No unique symbol for snippet')
  const { data, responseBytes } = await tool.adapter.retrieve('get_code_snippet', { qualified_name: qualified })
  return { snippets: [{ file: relative(root, text(data.file_path)), code: text(data.source) }], responseBytes }
}

export function scoreSource(snippets: { file: string; code: string }[], expected: string) {
  const body = expected.trim()
  const relevant = snippets.filter(s => s.file === shared && s.code.includes(body))
  return { fullBody: relevant.length > 0, snippets: snippets.length, matchingSnippets: relevant.length,
    sourceBytes: snippets.reduce((n, s) => n + Buffer.byteLength(s.code), 0) }
}

export async function dependencies(tool: Tool, depth: number, reverse: boolean, target = reverse ? shared : desktop) {
  if (tool.kind === 'symbols') throw new Error('Dependency queries unavailable')
  if (!/^[\w./-]+$/.test(target)) throw new Error('Invalid graph path')
  if (tool.kind === 'impact') {
    if ('affected' in tool.adapter) {
      if (!reverse) throw new Error('Forward dependencies unavailable')
      return tool.adapter.affected(target, depth)
    }
    const { data, responseBytes } = await tool.adapter.retrieve('impact_of', { target, depth, direction: reverse ? 'up' : 'down' })
    return { files: rows(data.nodes).filter(n => n.distance === depth).map(n => text(n.path)), responseBytes }
  }
  if ('snapshot' in tool) return tool.adapter.paths(target, depth, reverse)
  const pattern = depth === 2 ? '(a)-[:IMPORTS]->(m)-[:IMPORTS]->(b)' : '(a)-[:IMPORTS]->(b)'
  const query = `MATCH ${pattern} WHERE ${reverse ? 'b' : 'a'}.file_path = '${target}' RETURN ${reverse ? 'a' : 'b'}.file_path`
  const { data, responseBytes } = await tool.adapter.retrieve('query_graph', { query })
  if (data.has_more || data.truncated) throw new Error('Truncated graph response')
  return { files: rows(data.rows).map(row => text(row[0])), responseBytes }
}

async function diff(tool: Exclude<SearchTool, { kind: 'symbols' }>, root: string) {
  if ('provider' in tool) {
    const file = execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
    if (file !== database) throw new Error('Unexpected fixture diff')
    return tool.adapter.affected(file, 2)
  }
  const { data, responseBytes } = tool.kind === 'imports'
    ? await tool.adapter.retrieve('detect_changes', { depth: 2 })
    : await tool.adapter.retrieve('impact_of_diff', { base_ref: 'HEAD', direction: 'up', depth: 2 })
  if (data.truncated || data.impacted_has_more) throw new Error('Truncated impact response')
  if (!Array.isArray(data.changed_files) || !data.changed_files.includes(database)) throw new Error('Diff not detected')
  const files = tool.kind === 'impact' ? rows(data.affected_files).map(r => text(r.path)) : rows(data.impacted).map(r => text(r.file))
  return { files, responseBytes }
}

export async function retrieval(tool: Tool) {
  return withScenario('E04', async workspace => {
    const { root } = workspace
    prepare(root)
    const graph = groundTruth(root)
    if (graph.unresolved.length) throw new Error('Unresolved fixture imports')
    const direct = graph.direct['@fixture/desktop']
    const indirect = direct.flatMap(pkg => graph.direct[pkg]).filter(pkg => !direct.includes(pkg))
    const entry = (pkg: string) => 'packages/' + pkg.split('/')[1] + '/index.ts'
    return withAdapter(tool.adapter, workspace, async session => {
      const results = []
      if (!('snapshot' in tool)) {
        const find = () => lookup(tool, 'normalize')
        const first = await measure(find)
        results.push({ test: 'B05', durationMs: first.durationMs, responseBytes: first.result.responseBytes,
          score: evaluatePackages([shared], first.result.files) })
        const repeats = []
        for (let i = 0; i < 3; i++) {
          const { durationMs, result } = await measure(find)
          repeats.push({ durationMs, responseBytes: result.responseBytes, score: evaluatePackages([shared], result.files) })
        }
        const medianMs = repeats.map(r => r.durationMs).sort((a,b) => a-b)[1]
        results.push({ test: 'B12', repeats, medianMs, changeMs: medianMs - first.durationMs })
        const related = await measure(() => lookup(tool, 'heading'))
        results.push({ test: 'B13', durationMs: related.durationMs, responseBytes: related.result.responseBytes,
          score: evaluatePackages(['packages/components/index.ts'], related.result.files) })
        const context = await measure(() => snippet(tool, 'normalize', root, first.result.qualified))
        results.push({ test: 'B11', durationMs: context.durationMs, responseBytes: context.result.responseBytes,
          ...scoreSource(context.result.snippets, source(root, shared)) })
      }
      for (const [test, depth, reverse, expected] of [
        ['B06', 1, false, direct], ['B07', 2, false, indirect], ['B08', 1, true, graph.reverse['@fixture/shared']],
      ] as const) {
        if (benchmarkSupport(test, tool.profile).status === 'unsupported') continue
        const { durationMs, result } = await measure(() => dependencies(tool, depth, reverse))
        // Compare separate one-hop requests without replacing the native two-hop score.
        let separateHops
        if (test === 'B07' && tool.kind === 'imports' && !('snapshot' in tool)) {
          const firstHop = await dependencies(tool, 1, false)
          const paths = []
          for (const file of new Set(firstHop.files)) {
            paths.push(...(await dependencies(tool, 1, false, file)).files)
          }
          separateHops = evaluatePackages(indirect.map(entry), paths)
        }
        results.push({ test, evidence: tool.kind, durationMs, responseBytes: result.responseBytes,
          score: evaluatePackages(expected.map(entry), result.files), separateHops })
      }
      if (!('snapshot' in tool) && tool.kind !== 'symbols') {
        const { result, durationMs } = await measure(() => diff(tool, root))
        const apps = graph.reverse['@fixture/database'].map(pkg => pkg.split('/')[1])
        results.push({ test: 'B09', durationMs, responseBytes: result.responseBytes,
          score: evaluatePackages(apps.map(app => 'apps/' + app + '/index.ts'), result.files) })
        results.push({ test: 'B10', derivedFrom: 'B09', score: evaluatePackages(apps,
          result.files.filter(f => f.startsWith('apps/')).map(f => f.split('/')[1])) })
      }
      return { id: session.id, version: session.version, results: results.sort((a, b) => a.test.localeCompare(b.test)) }
    })
  })
}

if (import.meta.main) {
  const started = new Date().toISOString()
  const runs = []
  for (const mode of selectTools().primary) {
    const tool = mode.create()
    try {
      const run = await retrieval(tool)
      runs.push(run)
      console.log(run.id, run.version)
      for (const r of run.results) {
        const outcome = 'fullBody' in r ? (r.fullBody ? 'full source' : 'incomplete source')
          : r.score ? (r.score.exact ? 'exact' : 'mismatch') : 'median ' + r.medianMs?.toFixed(2) + ' ms'
        console.log(r.test, outcome)
      }
    } catch (error) {
      console.error(tool.kind, error)
      runs.push({ id: tool.adapter.id, error: String(error) })
      process.exitCode = 1
    }
  }
  mkdirSync('.benchmark/retrieval', { recursive: true })
  const file = '.benchmark/retrieval/' + started.replaceAll(':', '-') + '.json'
  writeFileSync(file, JSON.stringify({ started, runs }, null, 2) + '\n')
  console.log(file)
}
