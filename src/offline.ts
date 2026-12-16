import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { withAdapter, type PersistentAdapter, type BenchmarkAdapter } from './adapters/benchmark-adapter.ts'
import { selectTools } from './tool-selection.ts'
import { measure } from './clients/process.ts'
import { observe, reference, task } from './freshness.ts'

// Fail closed if started directly without the network-denial profile.
async function verifyBlock(host: string) {
  await new Promise<void>((resolve, reject) => {
    const socket = connect(9, host)
    socket.once('connect', () => {
      socket.destroy()
      reject(new Error('Unexpected IP connection'))
    })
    socket.once('error', error => {
      if ('code' in error && (error.code === 'EPERM' || error.code === 'EACCES')) resolve()
      else reject(error)
    })
  })
}

export async function checkPersistence(adapter: PersistentAdapter | (BenchmarkAdapter & Pick<PersistentAdapter, 'refresh'>), delayMs = 1100) {
  return withScenario('E04', async workspace => {
    // Match the relative imports used in B15–B17.
    for (const pkg of ['components', 'database']) {
      const file = join(workspace.root, 'packages', pkg, 'index.ts')
      writeFileSync(file, readFileSync(file, 'utf8').replace('@fixture/shared', '../shared/index.ts'))
    }
    const before = reference(workspace.root)
    return withAdapter(adapter, workspace, async session => {
      const query = () => session.query(task)
      const initial = await observe(query, before)
      const persistence = async (adapter: PersistentAdapter) => {
        const built = await adapter.indexedAt()
        // Keep second-resolution timestamps distinguishable across a restart.
        await sleep(delayMs)
        const restart = await measure(async () => {
          await adapter.restart()
          await adapter.capabilities()
          return adapter.indexedAt()
        })
        const reopened = await observe(query, before)
        const sameTimestamp = built === restart.result
        return { built, restartMs: restart.durationMs, reopenedAt: restart.result, sameTimestamp, reopened }
      }
      const restart = 'restart' in adapter ? await persistence(adapter) : undefined
      const file = join(workspace.root, 'packages/database/index.ts')
      writeFileSync(file, "export function readLabel(): string { return 'Desktop' }\n")
      const after = reference(workspace.root)
      const refresh = await measure(() => adapter.refresh())
      const updated = await observe(query, after)
      return {
        id: session.id, version: session.version, readyMs: session.readyMs,
        before, initial, ...restart, after, refreshMs: refresh.durationMs, updated,
      }
    })
  })
}

if (import.meta.main) {
  await verifyBlock('127.0.0.1')
  await verifyBlock('::1')
  const started = new Date().toISOString()
  const runs = []
  for (const mode of selectTools().modes) {
    const { adapter } = mode.create()
    if (!('refresh' in adapter)) continue
    try {
      const run = await checkPersistence(adapter)
      runs.push(run)
      console.log(run.id, 'same timestamp', run.sameTimestamp, 'restart ms', run.restartMs?.toFixed(1) ?? 'unsupported',
        'refresh ms', run.refreshMs.toFixed(1))
      for (const answer of [run.initial, run.reopened, run.updated]) {
        if (!answer) continue
        console.log(answer.status, 'exact' in answer ? answer.exact : answer.reason)
        if (answer.status === 'error') process.exitCode = 1
      }
    } catch (error) {
      runs.push({ id: adapter.id, error: String(error) })
      console.error(adapter.id, error)
      process.exitCode = 1
    }
  }
  mkdirSync('.benchmark/offline', { recursive: true })
  const file = '.benchmark/offline/' + started.replaceAll(':', '-') + '.json'
  writeFileSync(file, JSON.stringify({ started, runs }, null, 2) + '\n')
  console.log(file)
}
