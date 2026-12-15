import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { cacheRepository, resolveRepository, withCheckout } from '../src/repository-manager.ts'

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

test('refreshes branches and preserves complete pinned snapshots without the source', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'repomind-cache-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'source')
  const cache = join(dir, 'cache')
  const git = (cwd: string, ...args: string[]) => execFileSync('git', [
    '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'core.hooksPath=/dev/null', ...args,
  ], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' } }).trim()
  git(dir, 'init', '-q', '-b', 'main', root)
  const file = join(root, 'sample')
  writeFileSync(file, 'first')
  git(root, 'add', 'sample')
  git(root, 'commit', '-qm', 'first')
  const first = await cacheRepository(root, 'main', cache)
  assert.equal(first.reused, false)
  writeFileSync(file, 'second')
  git(root, 'commit', '-qam', 'second')
  writeFileSync(file, 'dirty')
  const next = await cacheRepository(root, 'main', cache)
  assert.equal(next.cacheDir, first.cacheDir)
  assert.equal(next.commit, git(root, 'rev-parse', 'HEAD'))
  assert.notEqual(next.commit, first.commit)
  renameSync(root, join(dir, 'offline'))
  await assert.rejects(cacheRepository(root, 'main', cache))
  for (const [snapshot, expected] of [[first, 'first'], [next, 'second']] as const) {
    const hit = await cacheRepository(root, snapshot.commit, cache)
    assert.equal(hit.reused, true)
    assert.equal(git(hit.cacheDir, 'show', hit.commit + ':sample'), expected)
  }
  await assert.rejects(cacheRepository(join(dir, 'other'), first.commit, cache))
  assert.equal(git(first.cacheDir, 'for-each-ref', 'refs/repomind/incoming'), '')
})

test('two tools share a pin but have independent files, Git refs and caches', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'repomind-pair-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const snapshot = await cacheRepository('.', 'HEAD', dir)
  const original = git(snapshot.cacheDir, 'show', snapshot.commit + ':package.json')
  await withCheckout(snapshot, async a => {
    assert.equal(git(a.root, 'rev-parse', 'HEAD'), snapshot.commit)
    assert.equal(git(a.root, 'rev-parse', '--abbrev-ref', 'HEAD'), 'HEAD')
    writeFileSync(join(a.root, 'package.json'), 'changed')
    writeFileSync(join(a.cacheDir, 'index'), 'private')
    git(a.root, 'branch', 'tool-local')
    await withCheckout(snapshot, async b => {
      assert.equal(git(b.root, 'rev-parse', 'HEAD'), snapshot.commit)
      assert.equal(git(b.root, 'status', '--porcelain'), '')
      assert.equal(git(b.root, 'branch', '--list', 'tool-local'), '')
      assert.equal(readFileSync(join(b.root, 'package.json'), 'utf8').trim(), original)
      assert.equal(existsSync(join(b.cacheDir, 'index')), false)
      assert.equal(readFileSync(join(a.root, 'package.json'), 'utf8'), 'changed')
    })
  })
  assert.equal(git(snapshot.cacheDir, 'branch', '--list', 'tool-local'), '')
})
