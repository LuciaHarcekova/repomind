import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { withMcp } from '../src/clients/mcp-client.ts'
import { scaleTool } from '../src/tool-config.ts'

const samples = {
  py: 'def marker(): return 1',
  js: 'function marker() { return 1 }',
  ts: 'function marker(): number { return 1 }',
  go: 'package sample\nfunc marker() int { return 1 }',
  rs: 'fn marker() -> i32 { 1 }',
  java: 'class Sample { int marker() { return 1; } }',
  php: '<?php function marker() { return 1; }',
  c: 'int marker(void) { return 1; }',
  cpp: 'int marker() { return 1; }',
  rb: 'def marker\n  1\nend',
  kt: 'fun marker(): Int = 1',
  swift: 'func marker() -> Int { return 1 }',
  lua: 'function marker() return 1 end',
  scala: 'object Sample { def marker(): Int = 1 }',
}

const parent = resolve('.benchmark/workspaces')
mkdirSync(parent, { recursive: true })
const run = mkdtempSync(join(parent, 'languages-'))
try {
  const cwd = join(run, 'fixture')
  mkdirSync(cwd)
  for (const [ext, source] of Object.entries(samples)) writeFileSync(join(cwd, 'sample.' + ext), source + '\n')
  await withMcp({ command: scaleTool.command, args: [], cwd, env: { CODE_INDEX_PATH: join(run, 'index') } }, async client => {
    async function call(name: string, args: Record<string, unknown>) {
      const { result } = await client.callTool(name, args)
      if (result.isError || !Array.isArray(result.content) || result.content[0]?.type !== 'text')
        throw new Error('Failed CodeScale operation ' + name)
      return JSON.parse(result.content[0].text)
    }
    const index = await call('index_folder', { path: cwd, use_ai_summaries: false })
    if (!index.success) throw new Error('Indexing failed')
    const answer = await call('search_symbols', { repo: index.repo, query: 'marker', max_results: 100 })
    for (const ext of Object.keys(samples)) {
      const match = answer.results.find((r: { file: string; name: string }) => r.file === 'sample.' + ext && r.name === 'marker')
      console.log(ext, match?.kind ?? 'no exact match', answer.results.filter((r: { file: string }) => r.file === 'sample.' + ext).map((r: { name: string }) => r.name).join(', '))
    }
  })
} finally {
  rmSync(run, { recursive: true, force: true })
}
