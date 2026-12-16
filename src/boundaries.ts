import { benchmarkSupport } from './benchmark-capabilities.ts'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { withAdapter, type Workspace } from './adapters/benchmark-adapter.ts'
import { selectTools } from './tool-selection.ts'
import { dependencies, lookup, type Tool } from './retrieval.ts'
import { evaluatePackages } from './evaluator.ts'

const dir = 'apps/desktop/'
const sibling = '../neighbor/apps/desktop/public.ts'
const cases = [
  ['B20', 'cross.ts', [sibling]],
  ['B21', 'left.ts', [dir + 'right.ts']],
  ['B21', 'right.ts', [dir + 'left.ts']],
  ['B22', 'alias.ts', [dir + 'public.ts']],
  ['B23', 'dynamic.ts', [dir + 'public.ts']],
  ['B24', 'index.ts', ['packages/components/index.ts', 'packages/database/index.ts']],
] as const

export function preparePair({ root, cacheDir }: Workspace) {
  const neighbor = join(cacheDir, 'neighbor')
  cpSync(root, neighbor, { recursive: true, filter: path => !path.endsWith('/node_modules') })
  for (const repo of [root, neighbor]) {
    execFileSync('git', ['init', '-q'], { cwd: repo })
    const marker = repo === root ? 'localMarker' : 'neighborMarker'
    writeFileSync(join(repo, dir, 'public.ts'), 'export function ' + marker + '() { return 1 }\n')
  }
  const config = join(root, 'tsconfig.json')
  const json = JSON.parse(readFileSync(config, 'utf8'))
  json.compilerOptions.paths = { '@probe/public': ['./' + dir + 'public.ts'] }
  writeFileSync(config, JSON.stringify(json))
  writeFileSync(join(root, '.gitignore'), 'node_modules/\n/' + dir + 'ignored.ts\n')
  const files = {
    'ignored.ts': 'export function excludedMarker() { return 1 }',
    'cross.ts': "import { neighborMarker } from '../../" + sibling + "'\nexport const external = neighborMarker()",
    'left.ts': "import { right } from './right.ts'\nexport function left(n: number): number { return n ? right(n-1) : 0 }",
    'right.ts': "import { left } from './left.ts'\nexport function right(n: number): number { return n ? left(n-1) : 0 }",
    'alias.ts': "import { localMarker } from '@probe/public'\nexport const viaAlias = localMarker()",
    'dynamic.ts': "export async function load() { return (await import('./public.ts')).localMarker() }",
  }
  for (const [file, body] of Object.entries(files)) writeFileSync(join(root, dir, file), body + '\n')
  return { root: neighbor, cacheDir }
}

export async function boundaries(create: () => Tool) {
  return withScenario('E05', async workspace => {
    const neighbor = preparePair(workspace)
    const other = create()
    const tool = create()
    const results: { test: string; probe: string; files?: string[]; score?: ReturnType<typeof evaluatePackages>; error?: string }[] = []
    async function check(test: string, probe: string, expected: readonly string[], query: () => Promise<{ files: string[] }>) {
      try {
        const { files } = await query()
        results.push({ test, probe, files, score: evaluatePackages(expected, files) })
      } catch (error) {
        results.push({ test, probe, error: String(error) })
      }
    }
    if (!('snapshot' in other)) await withAdapter(other.adapter, neighbor, async () => {
      await check('B20', 'neighbor control', [dir + 'public.ts'], () => lookup(other, 'neighborMarker'))
    })
    return withAdapter(tool.adapter, workspace, async ({ id, version }) => {
      if (!('snapshot' in tool)) {
        await check('B20', 'local control', [dir + 'public.ts'], () => lookup(tool, 'localMarker'))
        await check('B20', 'foreign definition', [], () => lookup(tool, 'neighborMarker'))
      }
      for (const [test, file, expected] of cases) {
        if (benchmarkSupport(test, tool.profile).status === 'unsupported') continue
        await check(test, file, expected, () => dependencies(tool, 1, false, dir + file))
      }
      if (!('snapshot' in tool)) await check('B25', 'ignored definition', [], () => lookup(tool, 'excludedMarker'))
      return { id, version, evidence: tool.kind, results }
    })
  })
}

if (import.meta.main) {
  const started = new Date().toISOString()
  const runs = []
  for (const { id, create } of selectTools().primary) {
    try {
      const run = await boundaries(create)
      runs.push(run)
      console.log(run.id, run.version)
      for (const r of run.results) {
        if (r.error) process.exitCode = 1
        console.log(r.test, r.probe, r.error ?? (r.score?.exact ? 'exact' : 'mismatch'), r.files)
      }
    } catch (error) {
      runs.push({ id, error: String(error) })
      console.error(error)
      process.exitCode = 1
    }
  }
  mkdirSync('.benchmark/boundaries', { recursive: true })
  const file = '.benchmark/boundaries/' + started.replaceAll(':', '-') + '.json'
  writeFileSync(file, JSON.stringify({ started, runs }, null, 2) + '\n')
  console.log(file)
}
