import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { basename, join } from 'node:path'
import type { Workspace } from '../../src/adapters/benchmark-adapter.ts'

export const scenarios = {
  E01: { name: 'Direct consumer', target: '@fixture/database' },
  E02: { name: 'Import without a call', target: '@fixture/shared' },
  E03: { name: 'Relative import without a call', target: '@fixture/shared' },
  E04: { name: 'Unlinked workspaces', target: '@fixture/shared' },
  E05: { name: 'Linked workspaces', target: '@fixture/shared' },
  E11: { name: 'Unused package', target: '@fixture/database' },
  E12: { name: 'Commented import', target: '@fixture/database' },
} as const

export type ScenarioId = keyof typeof scenarios

export async function withScenario<T>(id: ScenarioId, run: (workspace: Workspace) => Promise<T>) {
  // CodeScale rejects macOS system temporary directories for indexing.
  const workspaces = fileURLToPath(new URL('../../.benchmark/workspaces/', import.meta.url))
  mkdirSync(workspaces, { recursive: true })
  const cacheDir = realpathSync(mkdtempSync(join(workspaces, 'repomind-')))
  const root = join(cacheDir, 'fixture')
  try {
    cpSync(new URL('../../fixtures/typescript-monorepo/', import.meta.url), root, {
      recursive: true,
      filter: path => !['node_modules', '.claude', '.git', '.codebase-memory'].includes(basename(path)),
    })
    if (id === 'E02' || id === 'E03') {
      const path = id === 'E02' ? '@fixture/shared' : '../shared/index.ts'
      writeFileSync(join(root, 'packages/database/index.ts'),
        `import { normalize } from '${path}'\nexport function readLabel() { return normalize.name }\n`)
    }
    if (id === 'E05') {
      execFileSync('npm', ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: root })
    }
    if (id === 'E11' || id === 'E12') {
      const comment = id === 'E12' ? "// import { readLabel } from '@fixture/database'\n" : ''
      writeFileSync(join(root, 'apps/desktop/index.ts'),
        `import { heading } from '@fixture/components'\n${comment}export const title = heading('Desktop')\n`)
    }
    return await run({ root, cacheDir })
  } finally {
    rmSync(cacheDir, { recursive: true, force: true })
  }
}
