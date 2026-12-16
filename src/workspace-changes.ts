import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { withScenario } from '../benchmarks/correctness/scenarios.ts'
import { withAdapter, type BenchmarkAdapter } from './adapters/benchmark-adapter.ts'
import { selectTools } from './tool-selection.ts'
import { matches, observe, poll, reference, settings, task } from './freshness.ts'

export const changes = ['B15-delete', 'B15-move', 'B16-branch', 'B17-edit'] as const
type Change = typeof changes[number]

function prepare(root: string, change: Change) {
  // Confine all Git operations to the throwaway copy, even when launched by a Git hook.
  const git = (...args: string[]) => execFileSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=RepoMind',
    '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgSign=false', ...args,
  ], { cwd: root, env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1' } })
  git('init', '-q', '-b', 'baseline')
  for (const pkg of ['components', 'database']) {
    const file = join(root, 'packages', pkg, 'index.ts')
    writeFileSync(file, readFileSync(file, 'utf8').replace('@fixture/shared', '../shared/index.ts'))
  }
  const consumer = join(root, 'apps/desktop/consumer.ts')
  writeFileSync(consumer, "import { normalize } from '../../packages/shared/index.ts'\nexport function label() { return normalize('title') }\n")
  git('add', '.')
  git('commit', '-qm', 'Fixture baseline')
  const edit = () => writeFileSync(consumer, "export function label() { return 'title' }\n")
  if (change === 'B16-branch') {
    git('switch', '-qc', 'alternative')
    edit()
    git('commit', '-qam', 'Remove consumer import')
    git('switch', '-q', 'baseline')
  }
  return () => {
    switch (change) {
      case 'B15-delete': return unlinkSync(consumer)
      case 'B15-move': return renameSync(consumer, join(root, 'apps/web/consumer.ts'))
      case 'B16-branch': git('switch', '-q', 'alternative'); return
      case 'B17-edit': return edit()
    }
  }
}

export async function checkChange(factory: () => BenchmarkAdapter, change: Change, options = settings) {
  const clean = await withScenario('E04', async workspace => {
    const apply = prepare(workspace.root, change)
    const before = reference(workspace.root)
    apply()
    const after = reference(workspace.root)
    if (before.join() === after.join()) throw new Error('Expected different importer sets')
    const answer = await withAdapter(factory(), workspace, session =>
      observe(() => session.query(task), after))
    return { before, after, answer }
  })
  return withScenario('E04', async workspace => {
    const apply = prepare(workspace.root, change)
    return withAdapter(factory(), workspace, async session => {
      const query = () => session.query(task)
      const baseline = await observe(query, clean.before)
      const info = { id: session.id, version: session.version, change, baseline, clean }
      if (!('exact' in baseline && baseline.exact)) return { ...info, edit: null, matchesClean: null }
      apply()
      const edit = await poll(query, clean.after, options)
      const final = edit.samples.at(-1)
      return { ...info, edit, matchesClean: matches(final, clean.answer) }
    })
  })
}

if (import.meta.main) {
  const started = new Date().toISOString()
  const runs = []
  const { modes } = selectTools()
  for (const change of changes) {
    for (const { id, create, profile } of modes) {
      if (!('direct-importers' in profile) || 'snapshot' in profile) continue
      const factory = () => create().adapter
      try {
        const run = await checkChange(factory, change)
        runs.push(run)
        console.log(change, id, run.edit?.status ?? 'unscored', run.edit?.recoveryMs ?? '—', run.matchesClean)
        if (run.edit?.status === 'error' || run.baseline.status === 'error' || run.clean.answer.status === 'error')
          process.exitCode = 1
      } catch (error) {
        runs.push({ id, change, error: String(error) })
        console.error(id, change, error)
        process.exitCode = 1
      }
    }
  }
  mkdirSync('.benchmark/freshness', { recursive: true })
  const file = '.benchmark/freshness/changes-' + started.replaceAll(':', '-') + '.json'
  writeFileSync(file, JSON.stringify({ started, settings, runs }, null, 2) + '\n')
  console.log(file)
}
