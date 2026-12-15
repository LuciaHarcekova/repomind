import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

export async function resolveRepository(source: string, revision = 'HEAD') {
  if (!source || !revision || /^-|[\s:*?^~\\\[]|\.\.|@\{/.test(revision))
    throw new Error('Provide a repository and a branch, tag or commit SHA')

  if (!/^[\w+.-]+:|^[^/]+@[^/]+:/.test(source)) {
    const root = await realpath(source)
    if (await git(root, 'rev-parse', '--show-prefix'))
      throw new Error('Provide the Git repository root')
    return { source: root, revision, commit: await commitAt(root, revision) }
  }

  if (!/^https:\/\//i.test(source)) throw new Error('Use a local path or HTTPS URL')
  const url = new URL(source)
  if (url.username || url.password || url.search || url.hash)
    throw new Error('Use an HTTPS URL without credentials, query or fragment')

  // Fetch one revision so annotated tags can be peeled and non-commit objects rejected.
  const root = await mkdtemp(join(tmpdir(), 'repomind-resolve-'))
  try {
    await git(root, 'init', '--bare', '--quiet')
    await git(root, 'fetch', '--depth=1', '--filter=blob:none', '--no-tags', '--', url.href, revision)
    return { source: url.href, revision, commit: await commitAt(root, 'FETCH_HEAD') }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const [, , source, revision] = process.argv
  if (!source) throw new Error('Usage: npm run repo:resolve -- <path-or-https-url> [revision]')
  console.log(JSON.stringify(await resolveRepository(source, revision), null, 2))
}
