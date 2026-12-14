import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { measure, timeoutFor, type ToolProcess } from './process.ts'

const execute = promisify(execFile)

export async function runCli(config: ToolProcess) {
  const { command, args = [], cwd, env } = config
  const { result, durationMs } = await measure(() => execute(command, args, {
    cwd,
    env: { PATH: process.env.PATH, ...env },
    timeout: timeoutFor(config),
    killSignal: 'SIGKILL',
    maxBuffer: 16 * 1024 * 1024,
    encoding: 'utf8',
  }))
  return { ...result, durationMs }
}

export async function runJsonCli(config: ToolProcess) {
  const { stdout, stderr, durationMs } = await runCli(config)
  return { result: JSON.parse(stdout) as unknown, stderr, durationMs }
}
