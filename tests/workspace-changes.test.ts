import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { BenchmarkAdapter } from '../src/adapters/benchmark-adapter.ts'
import { changes, checkChange } from '../src/workspace-changes.ts'

const fast = { intervalMs: 1, timeoutMs: 300, targetMs: 200 }

for (const change of changes) {
  test(change + ' changes the consumer in isolated Git repositories', async () => {
    const roots = new Set<string>()
    function adapter(): BenchmarkAdapter {
      let root = ''
      const git = (...args: string[]) => execFileSync('git', args, {
        cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH },
      }).trim()
      return {
        id: 'test',
        async initialize(workspace) {
          root = workspace.root
          roots.add(root)
        },
        async index() { return { version: 'test' } },
        async capabilities() { return { 'direct-importers': { status: 'supported', evidence: 'imports' } } },
        async query() {
          const branch = git('branch', '--show-current')
          const status = git('status', '--porcelain')
          const packages = ['@fixture/components', '@fixture/database']
          if (branch === 'baseline' && !status) packages.push('@fixture/desktop')
          else if (change === 'B16-branch') {
            assert.equal(branch, 'alternative')
            assert.equal(status, '')
          } else {
            assert.equal(branch, 'baseline')
            assert.equal(git('diff', '--cached', '--name-only'), '')
            if (change === 'B17-edit') assert.match(status, /^M apps\/desktop\/consumer.ts/)
            else assert.match(status, /^D apps\/desktop\/consumer.ts/)
            if (change === 'B15-move') {
              assert.ok(existsSync(join(root, 'apps/web/consumer.ts')))
              packages.push('@fixture/web')
            }
          }
          return { status: 'ok', packages, responseBytes: 10 }
        },
        async dispose() {},
      }
    }
    const result = await checkChange(adapter, change, fast)
    assert.equal(result.edit?.status, 'on-time')
    assert.equal(result.matchesClean, true)
    assert.deepEqual(result.clean.before, ['@fixture/components', '@fixture/database', '@fixture/desktop'])
    const extra = change === 'B15-move' ? ['@fixture/web'] : []
    assert.deepEqual(result.clean.after, ['@fixture/components', '@fixture/database', ...extra])
    assert.equal(roots.size, 2)
    for (const root of roots) assert.ok(!existsSync(root))
  })
}
