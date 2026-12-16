import { cacheRepository, withCheckout } from '../src/repository-manager.ts'
import { codeGraph } from '../src/adapters/codegraph.ts'
import { codeGraphMcp } from '../src/adapters/codegraph-mcp.ts'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const snapshot = await cacheRepository('https://github.com/mongodb-js/compass.git', 'd59f2308f12ab05fb822b0f02a0a4a2eea6abb24')
const cases = [
  ['extractCollectionStats', 'packages/compass-indexes/src/modules/collection-stats.ts'],
  ['createRegularIndex', 'packages/compass-indexes/src/modules/regular-indexes.ts'],
  ['isReadyStatus', 'packages/compass-indexes/src/utils/fetch-status.ts'],
]
for (const create of [codeGraph, codeGraphMcp]) {
  const adapter = create()
  await withCheckout(snapshot, async workspace => {
    try {
      await adapter.initialize(workspace)
      await adapter.index()
      for (const [name, file] of cases) {
        if (!readFileSync(join(workspace.root, file), 'utf8').includes('export function ' + name + '('))
          throw new Error('Expected definition missing')
        const { files } = await adapter.lookup(name)
        console.log(adapter.id, name, files.includes(file) ? 'found' : 'missed', files.length, 'candidate files')
      }
    } catch (error) {
      console.error(adapter.id, error)
      process.exitCode = 1
    } finally { await adapter.dispose() }
  })
}
