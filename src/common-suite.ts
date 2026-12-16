import { selectTools } from './tool-selection.ts'
import { commonReport } from './common-report.ts'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const { ids, modes } = selectTools()
const directory = '.benchmark/common/' + new Date().toISOString().replaceAll(':', '-')
mkdirSync(directory, { recursive: true })
const manifest: Record<string, unknown> = {
  tools: ids,
  modes: modes.map(({ id, label, profile, tool }) => ({ id, label, profile, tool: tool.id, version: tool.version })),
}
for (const name of ['resources', 'retrieval', 'freshness', 'changes', 'offline', 'boundaries']) {
  console.log('Running', name)
  const output = execFileSync('npm', ['run', 'benchmark:' + name, '--', '--tools', ids.join(',')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  const file = output.trim().split('\n').at(-1)
  if (!file?.startsWith('.benchmark/') || !file.endsWith('.json')) throw new Error(output)
  manifest[name] = file
  writeFileSync(directory + '/manifest.json', JSON.stringify(manifest, null, 2) + '\n')
}
const output = directory + '/report.md'
writeFileSync(output, commonReport(directory + '/manifest.json'))
console.log(output)
