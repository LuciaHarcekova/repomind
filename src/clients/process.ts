export interface ToolProcess {
  command: string
  args?: string[]
  cwd: string
  env?: Record<string, string>
  timeoutMs?: number
}

export function timeoutFor(config: ToolProcess) {
  const ms = config.timeoutMs ?? 30_000
  if (!Number.isInteger(ms) || ms < 1 || ms > 2_147_483_647)
    throw new RangeError('Invalid timeoutMs')
  return ms
}

export async function measure<T>(operation: () => Promise<T>) {
  const start = performance.now()
  const result = await operation()
  return { result, durationMs: performance.now() - start }
}
