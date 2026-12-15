import { isTimeout, reliability } from './metrics.ts'
import { writeReport } from './reporter.ts'
import { createHash } from 'node:crypto'
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform, release, tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { withAdapter, type BenchmarkAdapter } from './adapters/benchmark-adapter.ts'
import { codebaseIndex } from './adapters/codebase-index.ts'
import { codebaseMemory } from './adapters/codebase-memory.ts'

const tasks = [
  { target: '@fixture/shared', expected: ['@fixture/components', '@fixture/database'] },
  { target: '@fixture/components', expected: ['@fixture/desktop', '@fixture/web'] },
  { target: '@fixture/database', expected: ['@fixture/desktop'] },
]
const repetitions = 3

function fingerprint(root: string) {
  const hash = createHash('sha256')
  for (const file of globSync('**/*', { cwd: root, withFileTypes: true })
    .filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(root.length + 1)).sort()) {
    hash.update(JSON.stringify([file, readFileSync(join(root, file), 'base64')]))
  }
  return hash.digest('hex')
}

export async function benchmark(adapter: BenchmarkAdapter, variant: 'original' | 'no-call') {
  const cacheDir = realpathSync(mkdtempSync(join(tmpdir(), 'repomind-')))
  const root = join(cacheDir, 'fixture')
  try {
    cpSync('fixtures/typescript-monorepo', root, {
      recursive: true,
      filter: path => !['node_modules', '.claude', '.git', '.codebase-memory'].includes(basename(path)),
    })
    if (variant === 'no-call') {
      writeFileSync(join(root, 'packages/database/index.ts'),
        "import { normalize } from '@fixture/shared'\nexport function readLabel() { return normalize.name }\n")
    }
    const fixtureSha256 = fingerprint(root)
    return await withAdapter(adapter, { root, cacheDir }, async session => {
      const results = []
      for (const { target, expected } of variant === 'original' ? tasks : tasks.slice(0, 1)) {
        const attempts = []
        for (let repetition = 1; repetition <= repetitions; repetition++) {
          const start = performance.now()
          try {
            const { result, durationMs } = await session.query({ kind: 'direct-importers', packageName: target })
            if (result.status === 'unsupported') {
              attempts.push({ repetition, ...result, durationMs })
              continue
            }
            const missing = expected.filter(name => !result.packages.includes(name))
            const extra = result.packages.filter(name => !expected.includes(name))
            attempts.push({ repetition, ...result, durationMs, missing, extra, exact: !missing.length && !extra.length })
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
        results.push({ target, expected, status, medianMs, attempts, reliability: metrics })
      }
      const { id, version, readyMs, capabilities } = session
      return { id, version, variant, fixtureSha256, readyMs, capabilities, results }
    })
  } catch (error) {
    return { id: adapter.id, variant, error: String(error) }
  } finally {
    rmSync(cacheDir, { recursive: true, force: true })
  }
}

async function main() {
  const started = new Date().toISOString()
  const machine = { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, node: process.version }
  const runs = []
  for (const variant of ['original', 'no-call'] as const) {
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
