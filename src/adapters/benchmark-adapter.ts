import { measure } from '../clients/process.ts'
import type { BenchmarkTask, Capabilities } from '../types/capabilities.ts'
import type { IndexResult, ObservedResult, QueryResult } from '../types/benchmark-result.ts'

export class StaleIndexError extends Error {}

export interface Workspace {
  readonly root: string
  readonly cacheDir: string
}

/** One instance per isolated run. Reject operational failures. */
export interface BenchmarkAdapter {
  readonly id: string
  initialize(workspace: Workspace): Promise<void>
  /** Resolve only once queries can run, including any required MCP startup. */
  index(): Promise<IndexResult>
  capabilities(): Promise<Capabilities>
  /** Return full manifest names and the original response payload size in bytes. */
  query(task: BenchmarkTask): Promise<QueryResult>
  /** Safe even after partial initialization. */
  dispose(): Promise<void>
}

export interface PersistentAdapter extends BenchmarkAdapter {
  /** Reconnect to the same workspace without requesting indexing. */
  restart(): Promise<void>
  indexedAt(): Promise<string>
  refresh(): Promise<void>
}

export async function withAdapter<T>(
  adapter: BenchmarkAdapter,
  workspace: Workspace,
  run: (session: {
    id: string
    version: string
    readyMs: number
    capabilities: Capabilities
    query: (task: BenchmarkTask) => Promise<{ result: ObservedResult; durationMs: number | null }>
  }) => Promise<T>,
): Promise<T> {
  try {
    const { result, durationMs } = await measure(async () => {
      await adapter.initialize(workspace)
      return adapter.index()
    })
    const capabilities = await adapter.capabilities()
    return await run({
      id: adapter.id,
      version: result.version,
      readyMs: durationMs,
      capabilities,
      async query(task) {
        const support = capabilities[task.kind]
        if (support.status === 'unsupported') return { result: { status: 'unsupported', reason: support.reason }, durationMs: null }
        const { result, durationMs } = await measure(() => adapter.query(task))
        if (result.status === 'unsupported') return { result, durationMs }
        const packages = [...new Set(result.packages)].sort()
        if (result.status === 'partial') {
          return { result: { ...result, evidence: support.evidence, packages }, durationMs }
        }
        if (support.status === 'partial') {
          return { result: { ...result, ...support, packages }, durationMs }
        }
        return { result: { ...result, evidence: support.evidence, packages }, durationMs }
      },
    })
  } finally {
    await adapter.dispose()
  }
}
