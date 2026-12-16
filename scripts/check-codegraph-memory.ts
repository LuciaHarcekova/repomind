import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { withMcp } from '../src/clients/mcp-client.ts'
import { graphTool } from '../src/tool-config.ts'

await withScenario('E04', async ({ root, cacheDir }) => {
  const config = { command: graphTool.command, cwd: root, env: { HOME: cacheDir },
    args: ['--mcp', '--graph-only', '--workspace', root] }
  const title = 'RepoMind fixture memory check'
  await withMcp(config, async session => {
    const { result } = await session.callTool('codegraph_memory_store', { kind: 'project_context', title, content: 'Synthetic fixture note' })
    console.log('store', JSON.stringify(result.content))
  })
  await withMcp(config, async session => {
    const { result } = await session.callTool('codegraph_memory_list', {})
    console.log('new session contains note', JSON.stringify(result.content).includes(title))
  })
  await withMcp({ ...config, args: [...config.args, '--profile', 'security'] }, async session => {
    console.log('security profile', (await session.listTools()).map(tool => tool.name))
  })
})
