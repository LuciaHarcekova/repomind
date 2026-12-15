import { scenarios, withScenario, type ScenarioId } from '../benchmarks/correctness/scenarios.ts'
import { groundTruth } from './ground-truth.ts'
import { evaluateAnswer, summarizeScores } from './evaluator.ts'
import { isTimeout, reliability } from './metrics.ts'
import { writeReport } from './reporter.ts'
import { createHash } from 'node:crypto'
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform, release } from 'node:os'
import { join } from 'node:path'
import { withAdapter, type BenchmarkAdapter } from './adapters/benchmark-adapter.ts'
import { codebaseIndex } from './adapters/codebase-index.ts'
import { codebaseMemory } from './adapters/codebase-memory.ts'

const repetitions = 3

function fingerprint(root: string) {
  const hash = createHash('sha256')
  for (const file of globSync('**/*', { cwd: root, withFileTypes: true })
    .filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(root.length + 1)).sort()) {
    hash.update(JSON.stringify([file, readFileSync(join(root, file), 'base64')]))
  }
  return hash.digest('hex')
}

export async function benchmark(adapter: BenchmarkAdapter, variant: ScenarioId) {
  try {
    return await withScenario(variant, async workspace => {
      const fixtureSha256 = fingerprint(workspace.root)
      const graph = groundTruth(workspace.root)
      if (graph.unresolved.length) throw new Error('Unresolved imports: ' + JSON.stringify(graph.unresolved))
      const target = scenarios[variant].target
      const expected = graph.reverse[target]
      if (!expected) throw new Error('Unknown reference target: ' + target)
      return withAdapter(adapter, workspace, async session => {
        const attempts = []
        for (let repetition = 1; repetition <= repetitions; repetition++) {
          const start = performance.now()
          try {
            const { result, durationMs } = await session.query({ kind: 'direct-importers', packageName: target })
            if (result.status === 'unsupported') {
              attempts.push({ repetition, ...result, durationMs })
              continue
            }
            const evaluation = evaluateAnswer(expected, result)
            if (evaluation.outcome === 'unsupported') throw new Error('Unexpected unsupported answer')
            const { missing, extra, exact } = evaluation.accuracy ?? evaluation.diagnostic
            attempts.push({ repetition, ...result, durationMs, missing, extra, exact, evaluation })
          } catch (error) {
            attempts.push({ repetition, status: 'error' as const, timedOut: isTimeout(error), error: String(error), durationMs: performance.now() - start })
          }
        }
        const metrics = reliability(attempts, repetitions)
        const medianMs = metrics.latency?.medianMs ?? null
        const status = attempts.some(a => a.status === 'error') ? 'error'
          : attempts.some(a => a.status === 'unsupported') ? 'unsupported'
          : attempts.some(a => a.status === 'partial') ? 'partial'
          : attempts.every(a => 'exact' in a && a.exact) ? 'passed' : 'failed'
        const evaluations = attempts.flatMap(a => 'evaluation' in a ? [a.evaluation] : [])
        const accuracy = summarizeScores(evaluations.flatMap(e => e.accuracy ? [e.accuracy] : []))
        const diagnostic = summarizeScores(evaluations.flatMap(e => e.outcome === 'partial' ? [e.diagnostic] : []))
        const results = [{ target, expected, status, medianMs, attempts, reliability: metrics, accuracy, diagnostic }]
        const { id, version, readyMs, capabilities } = session
        return { id, version, variant, fixtureSha256, readyMs, capabilities, results }
      })
    })
  } catch (error) {
    return { id: adapter.id, variant, error: String(error) }
  }
}

async function main() {
  const started = new Date().toISOString()
  const machine = { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, node: process.version }
  const runs = []
  for (const variant of Object.keys(scenarios) as ScenarioId[]) {
    for (const adapter of [codebaseIndex(), codebaseMemory(), codebaseMemory('CALLS')]) {
      const run = await benchmark(adapter, variant)
      runs.push(run)
      if ('error' in run) {
        console.error(run.id, variant, run.error)
        process.exitCode = 1
        continue
      }
      console.log(run.id, variant, 'ready', run.readyMs.toFixed(1), 'ms')
      for (const row of run.results) {
        const matches = row.attempts.filter(a => 'exact' in a && a.exact).length
        console.log(row.target, row.status, matches + '/' + repetitions, 'exact, median ms', row.medianMs?.toFixed(2) ?? '—')
        if (row.status === 'error') process.exitCode = 1
      }
    }
  }
  mkdirSync('.benchmark/results', { recursive: true })
  const file = '.benchmark/results/' + started.replaceAll(':', '-') + '.json'
  writeFileSync(file, JSON.stringify({ started, machine, repetitions, runs }, null, 2) + '\n')
  console.log(file)
  console.log(writeReport(file))
}

if (import.meta.main) await main()
