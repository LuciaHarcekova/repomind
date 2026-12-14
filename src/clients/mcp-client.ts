import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { measure, timeoutFor, type ToolProcess } from './process.ts'

export async function connectMcp(config: ToolProcess) {
  const { command, args, cwd, env } = config
  const timeout = timeoutFor(config)
  const client = new Client({ name: 'repomind', version: '0.1.0' })
  const transport = new StdioClientTransport({ command, args, cwd, env, stderr: 'ignore' })
  try {
    await client.connect(transport, { timeout })
  } catch (error) {
    await transport.close()
    throw error
  }

  return {
    async listTools() {
      const tools = []
      const seen = new Set<string>()
      let cursor: string | undefined
      do {
        const page = await client.listTools({ cursor }, { timeout })
        tools.push(...page.tools)
        cursor = page.nextCursor
        if (cursor && seen.has(cursor)) throw new Error('Repeated MCP pagination cursor')
        if (cursor) seen.add(cursor)
      } while (cursor)
      return tools
    },
    callTool(name: string, args: Record<string, unknown> = {}) {
      return measure(() => client.callTool({ name, arguments: args }, undefined, { timeout }))
    },
    close: () => client.close(),
  }
}

export async function withMcp<T>(
  config: ToolProcess,
  run: (session: Awaited<ReturnType<typeof connectMcp>>) => Promise<T>,
) {
  const session = await connectMcp(config)
  try {
    return await run(session)
  } finally {
    await session.close()
  }
}
