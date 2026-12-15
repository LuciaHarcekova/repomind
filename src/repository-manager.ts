import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Workspace } from './adapters/benchmark-adapter.ts'
import { runCli } from './clients/cli-client.ts'

const sha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i

async function git(cwd: string, ...args: string[]) {
  const { stdout } = await runCli({
    command: 'git', cwd, args: ['-c', 'core.hooksPath=/dev/null', ...args],
    env: { GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    timeoutMs: 120_000,
  })
  return stdout.trim()
}

async function commitAt(root: string, revision: string) {
  const commit = await git(root, 'rev-parse', '--verify', '--end-of-options', revision + '^{commit}')
  if (!sha.test(commit)) throw new Error('Expected a full Git commit SHA')
  return commit
}

function repositorySource(source: string, revision: string) {
  if (!source || !revision || /^-|[\s:*?^~\\\[]|\.\.|@\{/.test(revision))
    throw new Error('Provide a repository and a branch, tag or commit SHA')

  if (!/^[\w+.-]+:|^[^/]+@[^/]+:/.test(source)) return resolve(source)

  if (!/^https:\/\//i.test(source)) throw new Error('Use a local path or HTTPS URL')
  const url = new URL(source)
  if (url.username || url.password || url.search || url.hash)
    throw new Error('Use an HTTPS URL without credentials, query or fragment')

  return url.href
}

export async function resolveRepository(source: string, revision = 'HEAD') {
  const location = repositorySource(source, revision)
  if (!location.startsWith('https://')) {
    const root = await realpath(location)
    if (await git(root, 'rev-parse', '--show-prefix'))
      throw new Error('Provide the Git repository root')
    return { source: root, revision, commit: await commitAt(root, revision) }
  }

  // Fetch one revision so annotated tags can be peeled and non-commit objects rejected.
  const root = await mkdtemp(join(tmpdir(), 'repomind-resolve-'))
  try {
    await git(root, 'init', '--bare', '--quiet')
    await git(root, 'fetch', '--depth=1', '--filter=blob:none', '--no-tags', '--', location, revision)
    return { source: location, revision, commit: await commitAt(root, 'FETCH_HEAD') }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

const pin = (commit: string) => 'refs/repomind/pins/' + commit

export async function cacheRepository(source: string, revision = 'HEAD', directory = '.benchmark/repositories') {
  const location = repositorySource(source, revision)
  const key = createHash('sha256').update(location).digest('hex')
  const cacheDir = resolve(directory, key + '.git')
  await mkdir(cacheDir, { recursive: true })
  await git(cacheDir, 'init', '--bare', '--quiet')

  // Only full SHAs can bypass the source. Keep old pins reachable after branch moves.
  if (sha.test(revision)) {
    const commit = revision.toLowerCase()
    const saved = await git(cacheDir, 'for-each-ref', '--format=%(objectname)', pin(commit))
    if (saved === commit && await commitAt(cacheDir, pin(commit)) === commit)
      return { source: location, revision, commit, cacheDir, reused: true }
  }

  const target = location.startsWith('https://') ? revision : (await resolveRepository(location, revision)).commit
  // Use a private ref per fetch so parallel requests never read each other's FETCH_HEAD.
  const ref = 'refs/repomind/incoming/' + randomUUID()
  try {
    await git(cacheDir, 'fetch', '--depth=1', '--no-tags', '--no-write-fetch-head', '--', location, target + ':' + ref)
    const commit = await commitAt(cacheDir, ref)
    await git(cacheDir, 'update-ref', pin(commit), commit)
    return { source: location, revision, commit, cacheDir, reused: false }
  } finally {
    await git(cacheDir, 'update-ref', '-d', ref)
  }
}

export type Snapshot = Awaited<ReturnType<typeof cacheRepository>>

/** Call once per adapter. Only the pinned Git object cache survives the callback. */
export async function withCheckout<T>(snapshot: Snapshot, run: (workspace: Workspace) => Promise<T>) {
  const { commit } = snapshot
  if (!sha.test(commit)) throw new Error('Expected a pinned commit SHA')
  const source = await realpath(snapshot.cacheDir)
  const directory = await mkdtemp(join(tmpdir(), 'repomind-checkout-'))
  try {
    const base = await realpath(directory)
    const root = join(base, 'repository')
    const cacheDir = join(base, 'cache')
    await mkdir(cacheDir)
    // Fetch into independent Git metadata so even local refs and config stay private.
    await git(base, 'init', '--quiet', root)
    await git(root, 'fetch', '--depth=1', '--no-tags', '--', source, pin(commit))
    if (await commitAt(root, 'FETCH_HEAD') !== commit) throw new Error('Cached pin changed')
    await git(root, 'checkout', '--quiet', '--detach', commit)
    return await run({ root, cacheDir })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const cache = process.argv[2] === '--cache'
  const [source, revision] = process.argv.slice(cache ? 3 : 2)
  if (!source) throw new Error('Usage: npm run repo:resolve -- <path-or-https-url> [revision]')
  console.log(JSON.stringify(await (cache ? cacheRepository : resolveRepository)(source, revision), null, 2))
}
