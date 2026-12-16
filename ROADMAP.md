# Benchmark roadmap

## Milestone 1 · Compare two tools

**Question** · Which packages directly import `shared`?

Compare Codebase Index and Codebase Memory MCP through the Model Context Protocol (MCP). Use a controlled TypeScript workspace without an AI agent.

### 1. Prepare the repository

- [x] Accept a local Git repository or HTTPS URL and resolve the requested revision to a commit SHA.
- [x] Cache the repository under `.benchmark/` and exclude it from Git.
- [x] Create a disposable checkout at the same SHA for each tool.
- [x] Verify cleanup after success and failure. Preserve the original checkout and uncommitted changes.

**Acceptance test** · Run twice against the same SHA. Both runs start with identical files. Changes in one checkout never appear in another.

### 2. Define the fixture

- [x] Build the [TypeScript workspace](fixtures/typescript-monorepo/) with five packages.
- [x] Verify manifest dependencies and runtime imports in an offline temporary copy.

After `npm ci`, run `node --test tests/fixture.test.ts` with Node 24 and npm. Index only the fixture directory.

Each arrow represents a direct TypeScript import.

```text
desktop → components → shared
desktop → database   → shared
web     → components
```

Expected direct consumers are `components` and `database`. Count `desktop` and `web` as indirect consumers. Keep the answer key outside indexed files.

### 3. Connect to tools

- [x] Discover MCP operations and schemas, time calls, and close sessions.
- [x] Run CLI commands, parse JSON, and handle failures and timeouts.

Run `npm ci` and `npm test` with Node 24. Client tests use a local test server.

### 4. Run the comparison

- [x] Review [release pins, setup, and candidate queries](docs/tool-integrations.md).
- [x] Define and test the [adapter contract](src/adapters/benchmark-adapter.ts) for direct workspace imports.
- [x] Connect Codebase Index 2.1.3 and verify its live MCP schema and index health.
- [x] Verify Codebase Memory MCP 0.13.0 indexing, query schema, and graph access across sessions.
- [x] Map Codebase Index impact candidates to workspace packages. [Direct import coverage is partial](docs/tool-integrations.md#codebase-index-results).
- [x] Map Codebase Memory MCP imports and [test workspace paths separately from calls](docs/tool-integrations.md#codebase-memory-results).
- [x] Measure cold indexing until ready, then time three identical queries.
- [x] Record missing and extra packages per query. Report unsupported operations and execution errors separately.

Run `npm run benchmark:tools` after [setup](docs/tool-integrations.md). Each run writes JSON and Markdown under `.benchmark/results/`.

### 5. Report results

- [x] Generate a Markdown comparison with fixture hashes, machine, versions, timings, and package differences.
- [x] Keep partial evidence separate from direct imports. Require three exact direct results for a pass.

Rebuild the latest report with `npm run benchmark:report` or select a run with `npm run benchmark:report -- <path-to-json>`.

## Phase 5 · Correctness evaluation

- [x] 5.1 Define [evaluation rules and scoring examples](docs/evaluation.md).
- [x] 5.2 Generate [reference answers](src/ground-truth.ts) from TypeScript imports and verify linked and unlinked fixtures.
- [x] 5.3 Calculate [precision, recall, F1, and exact matches](src/evaluator.ts).
- [x] 5.4 Separate direct import evidence from call and impact estimates.
- [x] 5.5 Measure consistency, execution success, and latency variation.
- [x] 5.6 Verify [seven correctness scenarios](fixtures/README.md#correctness-scenarios), including linked and unlinked workspaces.
- [x] 5.7 Generate reference answers and score all seven scenarios in the benchmark runner.
- [x] 5.8 Report accuracy, partial evidence, capability coverage, and reliability in Markdown.
- [x] 5.9 [Verify two benchmark runs and document limitations](docs/correctness-results.md).

## Phase 6 · Common benchmarks

- [x] 6.1 Document [coverage and the first freshness experiment](docs/common-benchmarks.md).
- [x] 6.2 [Test automatic updates after removing and restoring an import](docs/common-benchmarks.md#b14-results) (B14).
- [x] 6.3 Verify [Git workspace changes](docs/common-benchmarks.md) (B15–B17).
- [x] 6.4 Verify [persistence and offline operation](docs/common-benchmarks.md#persistence-and-offline-operation) (B18–B19).
- [x] 6.5 Measure [startup time, storage, memory and CPU](docs/common-benchmarks.md#resource-consumption) (B01–B04).
- [x] 6.6 Verify [dependency, impact and context retrieval](docs/common-benchmarks.md#dependency-and-context-retrieval) (B05–B13).
- [x] 6.7 Test [multiple repositories, complex imports and exclusions](docs/common-benchmarks.md#repository-boundaries) (B20–B25).
- [x] 6.8 Automate reporting and [repeat the suite](docs/common-results.md).

## Phase 7 · Repository management

- [x] 7.1 Resolve a local repository root or public HTTPS URL to a commit SHA.
- [x] 7.2 Cache Git objects under `.benchmark/` and reuse pinned commits.
- [x] 7.3 Create an isolated checkout per tool at the pinned SHA.
- [x] 7.4 Verify cleanup and repeatability after successful and failed runs.

Run `npm run repo:resolve -- . HEAD` or `npm run repo:resolve -- https://github.com/mongodb-js/compass.git HEAD`. Replace `HEAD` with a branch, tag or full commit SHA. HTTPS resolution uses a temporary shallow fetch. Local edits stay outside the resolved commit.

### Cache a snapshot

```sh
npm run repo:cache -- https://github.com/mongodb-js/compass.git HEAD
```

Replace the URL with a local repository root to cache committed files. Each source has a bare Git cache under `.benchmark/repositories/`. Branches, tags and `HEAD` refresh from the source. Repeat with the returned full SHA to work offline (`reused: true`). Pinned snapshots persist until the cache is removed.

### Isolate each tool

Resolve and cache once. Call `withCheckout(snapshot, async workspace => …)` for each adapter. Each callback gets a detached checkout with independent Git metadata and a temporary cache directory. Codebase Index shares the installed parser and stores its index inside the checkout.

The [checkout test](tests/repository-manager.test.ts) runs the same pin three times with a simulated failure in the middle. Each run starts clean and removes its checkout and temporary cache. Staged, unstaged and untracked source files remain intact.

## Phase 8 · Compare seven tools

- [x] 8.1.1 [Review the adapter architecture](docs/tool-integrations.md#adding-a-third-tool).
- [x] 8.1.2 Map [B01–B25 to required capabilities and evidence](docs/tool-integrations.md#benchmark-capabilities).
- [x] 8.1.3 Centralise [tool registration, versions and query modes](docs/tool-integrations.md#tool-registry).
- [x] 8.1.4 [Run selected tools across the suite](docs/common-benchmarks.md#repeat-the-suite).
- [x] 8.1.5 Generate [reports for any selection of tools](docs/common-benchmarks.md#reading-the-report).
- [x] 8.2 Integrate TokenSave.
  - [x] 8.2.1 [Review installation, license and benchmark compatibility](docs/tool-integrations.md#tokensave).
  - [x] 8.2.2 Pin and verify the release in an isolated installation.
  - [x] 8.2.3 Discover MCP operations and verify response schemas.
  - [x] 8.2.4 Implement and register the adapter.
  - [x] 8.2.5 [Validate fixture correctness and rename previews](docs/correctness-results.md#tokensave-7191).
  - [x] 8.2.6 Run applicable benchmarks and [update the comparison](docs/common-results.md).
- [x] 8.3 Integrate Dependency Cruiser.
  - [x] 8.3.1 [Verify CLI output, workspace resolution and architectural rules](docs/tool-integrations.md#dependency-cruiser).
  - [x] 8.3.2 Register the CLI adapter and separate unresolved imports from resolved edges.
  - [x] 8.3.3 [Validate direct importers and JSDoc detection](docs/correctness-results.md#dependency-cruiser-1891).
  - [x] 8.3.4 Run applicable benchmarks and [update the comparison](docs/common-results.md).
- [x] 8.4 Integrate CodeGraph MCP.
  - [x] 8.4.1 [Verify CLI and MCP operations](docs/tool-integrations.md#codegraph-mcp).
  - [x] 8.4.2 Register the file dependents adapter.
  - [x] 8.4.3 [Check fixture accuracy](docs/correctness-results.md#codegraph-mcp-141).
  - [x] 8.4.4 Compare automatic updates with watching disabled.
  - [x] 8.4.5 Measure persistence, offline refresh and resource use.
  - [x] 8.4.6 [Compare five tools](docs/common-results.md).
- [x] 8.5 Integrate CodeScale MCP.
  - [x] 8.5.1 [Verify MCP startup, indexing and symbol retrieval](docs/tool-integrations.md#codescale-mcp).
  - [x] 8.5.2 Register the adapter and map supported operations.
  - [x] 8.5.3 [Check language support and run applicable fixture benchmarks](docs/codescale-results.md).
- [x] 8.6 Integrate CodeGraph.
- [x] 8.7 [Compare all seven tools](docs/common-results.md) and [shortlist candidates](PROPOSAL.md).

## Next milestones

1. Validate the strongest candidates on MongoDB Compass.
2. Compare agent accuracy, token use, time, and cost against a baseline.
3. Decide whether to adopt, extend, or build.
