import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runCli, runJsonCli } from '../src/clients/cli-client.ts'
import { withMcp } from '../src/clients/mcp-client.ts'

const node = (script: string) => ({
  cwd: process.cwd(), command: process.execPath, args: ['-e', script],
})

test('CLI separates JSON and diagnostics and passes literal arguments', async () => {
  const config = node('console.error("log"); console.log(JSON.stringify(process.argv[1]))')
  config.args.push('$HOME && echo unexpected')
  const out = await runJsonCli(config)
  assert.equal(out.result, config.args.at(-1))
  assert.equal(out.stderr.trim(), 'log')
  assert.ok(out.durationMs > 0)
})

test('CLI rejects failures, invalid JSON and timeouts', async () => {
  await assert.rejects(runCli(node('process.exit(7)')), { code: 7 })
  await assert.rejects(runJsonCli(node('console.log("invalid")')), SyntaxError)
  await assert.rejects(runCli({ ...node('setInterval(()=>{},1000)'), timeoutMs: 100 }), { killed: true })
})

// A local line-delimited JSON-RPC server exercises the real SDK transport.
const server = node(`
  require('node:readline').createInterface({input:process.stdin}).on('line', line => {
    const {id, method, params} = JSON.parse(line)
    if (id === undefined) return
    let result
    if (method === 'initialize') {
      result = {protocolVersion:params.protocolVersion, capabilities:{tools:{}},
        serverInfo:{name:'test',version:'1'}}
    } else if (method === 'tools/list') {
      const name = params.cursor ? 'fail' : 'echo'
      result = {tools:[{name,inputSchema:{type:'object'}}],nextCursor:params.cursor ? undefined : '2'}
    } else if (method === 'tools/call') {
      if (params.name === 'hang') return
      result = {isError:params.name==='fail',content:[{type:'text',text:params.arguments.value || 'failed'}]}
    }
    console.log(JSON.stringify({jsonrpc:'2.0',id,result}))
  })
`)

test('MCP discovers schemas across pages, measures calls and preserves tool errors', async () => {
  await withMcp(server, async session => {
    const tools = await session.listTools()
    assert.deepEqual(tools.map(t => t.name), ['echo','fail'])
    assert.equal(tools[0].inputSchema.type, 'object')
    const { result, durationMs } = await session.callTool('echo', { value: 'shared' })
    assert.deepEqual(result.content, [{type:'text',text:'shared'}])
    assert.ok(durationMs > 0)
    assert.equal((await session.callTool('fail')).result.isError, true)
  })
})

test('MCP times out and closes on an unanswered call', async () => {
  await assert.rejects(withMcp({ ...server, timeoutMs: 500 }, s => s.callTool('hang')), /timed out/i)
})

test('MCP rejects a server that exits during initialization', async () => {
  await assert.rejects(withMcp(node('process.exit(1)'), async () => 'unexpected'), /closed/i)
})
