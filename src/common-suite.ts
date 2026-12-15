import { commonReport } from './common-report.ts'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const directory = '.benchmark/common/' + new Date().toISOString().replaceAll(':', '-')
mkdirSync(directory, { recursive: true })
const manifest: Record<string, string> = {}
for (const name of ['resources', 'retrieval', 'freshness', 'changes', 'offline', 'boundaries']) {
  console.log('Running', name)
  const output = execFileSync('npm', ['run', 'benchmark:' + name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  const file = output.trim().split('\n').at(-1)
  if (!file?.startsWith('.benchmark/') || !file.endsWith('.json')) throw new Error(output)
  manifest[name] = file
  writeFileSync(directory + '/manifest.json', JSON.stringify(manifest, null, 2) + '\n')
}
const output = directory + '/report.md'
writeFileSync(output, commonReport(directory + '/manifest.json'))
console.log(output)
