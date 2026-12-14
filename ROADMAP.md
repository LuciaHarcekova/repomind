# Benchmark roadmap

## Milestone 1 · Compare two tools

**Question** · Which packages directly import `shared`?

Compare Codebase Index and Codebase Memory MCP through the Model Context Protocol (MCP). Use a controlled TypeScript workspace without an AI agent.

### 1. Prepare the repository

- [ ] Accept a local Git repository or HTTPS URL and resolve the requested revision to a commit SHA.
- [ ] Cache the repository under `.benchmark/` and exclude it from Git.
- [ ] Create a disposable checkout at the same SHA for each tool.
- [ ] Verify cleanup after success and failure. Preserve the original checkout and uncommitted changes.

**Acceptance test** · Run twice against the same SHA. Both runs start with identical files. Changes in one checkout never appear in another.

### 2. Define the fixture

- [x] Build the [TypeScript workspace](fixtures/typescript-monorepo/) with five packages.
- [x] Verify manifest dependencies and runtime imports in an offline temporary copy.

Run `node --test tests/fixture.test.ts` with Node 24 and npm. Index only the fixture directory.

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

Run `npm run benchmark:tools` after [setup](docs/tool-integrations.md). Each run writes JSON under `.benchmark/results/`.

### 5. Report results

Record the fixture SHA, machine, and tool versions. Pass only when all three queries return exactly the expected set.

| Tool | Cold index (s) | Median query (ms) | Missing | Extra | Status |
| --- | --- | --- | --- | --- | --- |
| Codebase Index | — | — | — | — | Untested |
| Codebase Memory MCP | — | — | — | — | Untested |

**Done when** one command prepares both checkouts, runs the comparison, and generates a Markdown report.

## Next milestones

1. Test freshness, persistence, offline use, and resource consumption.
2. Expand to seven tools and validate the strongest candidates on MongoDB Compass.
3. Compare agent accuracy, token use, time, and cost against a baseline.
4. Decide whether to adopt, extend, or build.
