import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { resolveRepository } from '../src/repository-manager.ts'

test('resolves branches, annotated tags and pinned commits without changing the source', async t => {
  const root = mkdtempSync(join(tmpdir(), 'repository with spaces-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', [
    '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'core.hooksPath=/dev/null', ...args,
  ], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1' } }).trim()
  git('init', '-q', '-b', 'main')
  const file = join(root, 'sample')
  writeFileSync(file, 'original')
  git('add', 'sample')
  git('commit', '-qm', 'initial')
  const first = git('rev-parse', 'HEAD')
  git('tag', '-a', 'v1', '-m', 'release')
  git('commit', '--allow-empty', '-qm', 'next')
  const second = git('rev-parse', 'HEAD')
  writeFileSync(file, 'local edit')
  const status = git('status', '--porcelain')
  assert.equal((await resolveRepository(root)).commit, second)
  assert.equal((await resolveRepository(root, 'main')).commit, second)
  assert.equal((await resolveRepository(root, 'v1')).commit, first)
  assert.equal((await resolveRepository(root, first)).commit, first)
  await assert.rejects(resolveRepository(root, 'missing'))
  await assert.rejects(resolveRepository(root, git('rev-parse', 'HEAD:sample')))
  assert.equal(git('status', '--porcelain'), status)
  assert.equal(git('symbolic-ref', '--short', 'HEAD'), 'main')
  assert.equal(readFileSync(file, 'utf8'), 'local edit')
})

test('rejects unsafe remote inputs before fetching', async () => {
  for (const source of ['http://example.org/repo', 'git@example.org:repo', 'https://token@example.org/repo'])
    await assert.rejects(resolveRepository(source), /HTTPS/)
  for (const revision of ['--all', 'main:other', '*', ''])
    await assert.rejects(resolveRepository('https://example.org/repo', revision), /revision|branch/)
})
