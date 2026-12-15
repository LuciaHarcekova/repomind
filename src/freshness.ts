import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { StaleIndexError, withAdapter, type BenchmarkAdapter } from './adapters/benchmark-adapter.ts'
import { codebaseIndex } from './adapters/codebase-index.ts'
import { codebaseMemory } from './adapters/codebase-memory.ts'
import { groundTruth } from './ground-truth.ts'
import { evaluatePackages } from './evaluator.ts'
import type { ObservedResult } from './types/benchmark-result.ts'

export const task = { kind: 'direct-importers', packageName: '@fixture/shared' } as const
const source = 'packages/database/index.ts'
const removed = "export function readLabel(): string { return 'Desktop' }\n"
export const settings = { intervalMs: 250, timeoutMs: 10_000, targetMs: 5_000 }
type Query = () => Promise<{ result: ObservedResult }>

export async function observe(query: Query, expected: string[]) {
  try {
    const { result } = await query()
    if (result.status === 'unsupported') return result
    return { ...result, exact: evaluatePackages(expected, result.packages).exact }
  } catch (error) {
    return { status: error instanceof StaleIndexError ? 'stale' as const : 'error' as const, reason: String(error) }
  }
}

export async function poll(query: Query, expected: string[], options = settings) {
  const started = performance.now()
  const samples = []
  let first: number | null = null
  let next = started
  while (performance.now() - started < options.timeoutMs) {
    const answer = await observe(query, expected)
    const elapsedMs = performance.now() - started
    samples.push({ elapsedMs, ...answer })
    if (elapsedMs > options.timeoutMs || answer.status === 'unsupported') break
    if ('exact' in answer && answer.exact) {
      if (first !== null) {
        return { status: first <= options.targetMs ? 'on-time' : 'slow', recoveryMs: first, samples }
      }
      first = elapsedMs
    } else first = null
    next = Math.max(next + options.intervalMs, performance.now())
    await sleep(Math.max(0, Math.min(next - performance.now(), options.timeoutMs - elapsedMs)))
  }
  const status = samples.at(-1)?.status === 'unsupported' ? 'unsupported'
    : samples.every(s => s.status === 'error') ? 'error' : 'timeout'
  return { status, recoveryMs: null, samples }
}

export function reference(root: string) {
  const graph = groundTruth(root)
  if (graph.unresolved.length) throw new Error('Unresolved reference graph')
  return graph.reverse[task.packageName]
}

function prepare(root: string) {
  // Give file watchers a Git root without touching the developer's checkout.
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['add', '--', source], { cwd: root })
}

type Answer = Awaited<ReturnType<typeof observe>>

export function matches(a: Answer | undefined, b: Answer) {
  if (!a || !('packages' in a) || !('packages' in b)) return null
  return evaluatePackages(a.packages, b.packages).exact
}

export async function freshness(factory: () => BenchmarkAdapter, options = settings) {
  const live = await withScenario('E04', async workspace => {
    prepare(workspace.root)
    const file = join(workspace.root, source)
    const original = readFileSync(file, 'utf8')
    const before = reference(workspace.root)
    writeFileSync(file, removed)
    const after = reference(workspace.root)
    writeFileSync(file, original)
    if (evaluatePackages(before, after).exact) throw new Error('Edit must change the answer')
    return withAdapter(factory(), workspace, async session => {
      const query = () => session.query(task)
      const baseline = await observe(query, before)
      const info = { id: session.id, version: session.version, baseline, before, after }
      if (!('exact' in baseline && baseline.exact)) return { ...info, edits: null }
      writeFileSync(file, removed)
      const removal = await poll(query, after, options)
      writeFileSync(file, original)
      const restoration = await poll(query, before, options)
      // A cached original answer cannot prove recovery if the removal never appeared.
      if (removal.recoveryMs === null) {
        restoration.status = 'unscored'
        restoration.recoveryMs = null
      }
      return { ...info, edits: { removal, restoration } }
    })
  })

  async function rebuild(edit: boolean) {
    return withScenario('E04', async workspace => {
      prepare(workspace.root)
      if (edit) writeFileSync(join(workspace.root, source), removed)
      return withAdapter(factory(), workspace, session =>
        observe(() => session.query(task), edit ? live.after : live.before))
    })
  }
  const clean = { original: await rebuild(false), removed: await rebuild(true) }
  const matchesClean = {
    baseline: matches(live.baseline, clean.original),
    removal: matches(live.edits?.removal.samples.at(-1), clean.removed),
    restoration: matches(live.edits?.restoration.samples.at(-1), clean.original),
  }
  return { ...live, clean, matchesClean }
}

if (import.meta.main) {
  const started = new Date().toISOString()
  const runs = []
  for (const factory of [codebaseIndex, codebaseMemory, () => codebaseMemory('CALLS')]) {
    const id = factory().id
    try {
      const run = await freshness(factory)
      runs.push(run)
      console.log(id, run.edits ? 'baseline matched' : 'baseline unscored', run.baseline.status)
      for (const [phase, edit] of Object.entries(run.edits ?? {})) {
        const warnings = edit.samples.filter(s => s.status === 'stale').length
        console.log(phase, edit.status, edit.recoveryMs, 'ms, stale warnings', warnings)
      }
      console.log('Final samples match clean indexes', run.matchesClean)
    } catch (error) {
      runs.push({ id, error: String(error) })
      console.error(id, error)
      process.exitCode = 1
    }
  }
  mkdirSync('.benchmark/freshness', { recursive: true })
  const file = '.benchmark/freshness/' + started.replaceAll(':', '-') + '.json'
  writeFileSync(file, JSON.stringify({ started, settings, runs }, null, 2) + '\n')
  console.log(file)
}
