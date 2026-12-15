import { execFile } from 'node:child_process'
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform, release } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { codebaseIndex } from './adapters/codebase-index.ts'
import { codebaseMemory } from './adapters/codebase-memory.ts'

const execute = promisify(execFile)
const binary = resolve('.benchmark/cbm/codebase-memory-mcp')

export function parseProcesses(stdout: string) {
  return stdout.split('\n').flatMap(line => {
    const fields = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d:.]+)\s+(.+)$/)
    if (!fields) return []
    const [, pid, parent, rss, time, command] = fields
    const seconds = time.split(':').reduce((sum, field) => sum * 60 + Number(field), 0)
    return [{ pid: Number(pid), parent: Number(parent), rssBytes: Number(rss) * 1024,
      cpuMs: Math.round(seconds * 1000), command }]
  })
}

async function snapshot() {
  const probe = execute('/bin/ps', ['-wwaxo', 'pid=,ppid=,rss=,time=,comm='], { maxBuffer: 8 * 1024 * 1024 })
  const { stdout } = await probe
  return parseProcesses(stdout).filter(row => row.pid !== probe.child.pid)
}

export function sampler(parent: number, existing: Set<number>, detachedBinary?: string) {
  const cpu = new Map<number, number>()
  let peakRssBytes = 0, samples = 0, detachedSeen = false
  return {
    add(rows: ReturnType<typeof parseProcesses>) {
      const owned = new Set([parent])
      // A detached daemon may already have been reparented before the first sample.
      for (const row of rows) {
        if (row.command === detachedBinary && row.parent === 1 && !existing.has(row.pid)) {
          owned.add(row.pid)
          detachedSeen = true
        }
      }
      let size
      do {
        size = owned.size
        for (const row of rows) {
          if (owned.has(row.parent) && !existing.has(row.pid) && !['ps', '/bin/ps', '(ps)'].includes(row.command))
            owned.add(row.pid)
        }
      } while (size !== owned.size)
      let rss = 0
      for (const row of rows) {
        if (row.pid === parent || !owned.has(row.pid)) continue
        rss += row.rssBytes
        cpu.set(row.pid, Math.max(cpu.get(row.pid) ?? 0, row.cpuMs))
      }
      peakRssBytes = Math.max(peakRssBytes, rss)
      samples++
    },
    result() {
      if (!peakRssBytes) throw new Error('No tool processes sampled')
      const cpuMs = [...cpu.values()].reduce((sum, value) => sum + value, 0)
      return { samples, processes: cpu.size, detachedSeen, peakRssBytes, cpuMs }
    },
  }
}

export function storage(root: string) {
  let indexBytes = 0, cacheBytes = 0
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const bytes = statSync(join(entry.parentPath, entry.name)).size
    cacheBytes += bytes
    const base = entry.name.replace(/-(wal|shm)$/, '')
    if (base === 'index.sqlite' || base.endsWith('-fixture.db')) indexBytes += bytes
  }
  if (!indexBytes) throw new Error('Project index not found')
  return { cacheBytes, indexBytes }
}

async function run(tool: 'codebase-index' | 'codebase-memory') {
  return withScenario('E04', async workspace => {
    const adapter = tool === 'codebase-index' ? codebaseIndex() : codebaseMemory()
    const cache = tool === 'codebase-index' ? join(workspace.root, '.claude/cache/codebase-index')
      : join(workspace.cacheDir, 'cbm')
    const existing = new Set((await snapshot()).map(row => row.pid))
    const monitor = sampler(process.pid, existing, tool === 'codebase-memory' ? binary : undefined)
    let active = true
    const sample = async () => {
      while (active) {
        monitor.add(await snapshot())
        if (active) await sleep(20)
      }
    }
    let failure: unknown
    const sampling = sample().catch(error => { failure = error })
    const start = performance.now()
    let readyMs: number, version: string
    try {
      await adapter.initialize(workspace)
      version = (await adapter.index()).version
      readyMs = performance.now() - start
    } finally {
      active = false
      await sampling
      await adapter.dispose()
    }
    if (failure) throw failure
    return { tool, version, readyMs, ...monitor.result(), ...storage(cache) }
  })
}

if (import.meta.main) {
  if (platform() !== 'darwin') throw new Error('This sampler requires macOS ps')
  const started = new Date().toISOString()
  const runs: (Awaited<ReturnType<typeof run>> & { repetition: number })[] = []
  for (let repetition = 1; repetition <= 3; repetition++) {
    for (const tool of ['codebase-index', 'codebase-memory'] as const) {
      const result = await run(tool)
      runs.push({ repetition, ...result })
      console.log(tool, repetition, result.samples, 'samples')
    }
  }
  mkdirSync('.benchmark/resources', { recursive: true })
  const file = '.benchmark/resources/' + started.replaceAll(':', '-') + '.json'
  const medians = [...new Set(runs.map(r => r.tool))].map(tool => {
    const group = runs.filter(r => r.tool === tool)
    const median = (key: 'readyMs' | 'cpuMs' | 'peakRssBytes' | 'indexBytes' | 'cacheBytes') =>
      group.map(r => r[key]).sort((a, b) => a - b)[1]
    return { tool, readyMs: median('readyMs'), cpuMs: median('cpuMs'),
      peakRssBytes: median('peakRssBytes'), indexBytes: median('indexBytes'), cacheBytes: median('cacheBytes') }
  })
  console.table(medians)
  const machine = { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, node: process.version }
  writeFileSync(file, JSON.stringify({ started, machine, medians, runs }, null, 2) + '\n')
  console.log(file)
}
