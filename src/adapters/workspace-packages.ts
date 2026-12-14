import { globSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function workspacePackages(root: string) {
  const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
  const patterns = read('package.json').workspaces
  if (!Array.isArray(patterns)) throw new Error('Expected npm workspace patterns')
  const files = globSync(patterns.map(p => p + '/package.json'), {
    cwd: root, exclude: ['**/node_modules/**'],
  })
  return files.map(file => {
    const { name, exports } = read(file)
    if (typeof name !== 'string') throw new Error('Missing package name in ' + file)
    return { dir: dirname(file), name, entry: exports }
  }).sort((a, b) => b.dir.length - a.dir.length)
}
