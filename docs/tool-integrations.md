# Phase 4.1 · Tool integrations

**Codebase Index** · Verified on Apple Silicon with Python 3.11. Run `npm run setup:cbi` once, then `npm run check:cbi`. Setup downloads the TypeScript parser. The check builds a disposable index, validates the `impact_of` schema and checks index freshness.

**Codebase Memory MCP** · Run `npm run setup:cbm` on Apple Silicon, then `npm run check:cbm`. Setup verifies the archive SHA-256 and extracts only the executable. The daemon requires local socket access.

The check indexes a disposable fixture and verifies the same project, root, and graph counts in a second session. Version 0.13.0 exposed 17 operations. The fixture produced 24 nodes, 26 edges, and one unresolved call.

| Setup | [Codebase Index v2.1.3](https://github.com/denfry/codebase-index/tree/v2.1.3) | [Codebase Memory MCP v0.13.0](https://github.com/DeusData/codebase-memory-mcp/tree/v0.13.0) |
| --- | --- | --- |
| License | [MIT](https://github.com/denfry/codebase-index/blob/v2.1.3/LICENSE) | [MIT](https://github.com/DeusData/codebase-memory-mcp/blob/v0.13.0/LICENSE) |
| Install | Python 3.11+ virtual environment, `pip install "codebase-index[mcp]==2.1.3"` | Verify and extract [codebase-memory-mcp-darwin-arm64.tar.gz](https://github.com/DeusData/codebase-memory-mcp/releases/tag/v0.13.0) for Apple Silicon |
| Runtime | Python with MCP extra | Native binary with local coordination daemon |
| Start | Run `codebase-index index` in the fixture, then [`codebase-index mcp --root <fixture>`](https://github.com/denfry/codebase-index/blob/v2.1.3/docs/MCP.md) | Launch `codebase-memory-mcp` over stdio in the fixture. Pass `repo_path` to `index_repository`. Use the returned `project` for `index_status` and `query_graph`. |
| CLI checks | `codebase-index doctor`, `codebase-index impact packages/shared/index.ts --direction up --depth 1` | `codebase-memory-mcp cli list_projects`, `codebase-memory-mcp cli query_graph --project <id> --query <query>` |
| Storage | Use the fixture’s `.claude/cache/codebase-index/index.sqlite`. The full CLI build ignores `CBX_DB_PATH`. | Set [`CBM_CACHE_DIR`](https://github.com/DeusData/codebase-memory-mcp/blob/v0.13.0/README.md) to a fresh directory outside the fixture |
| Network | Local by default | Local graph and daemon. Verify external traffic separately. |

Download dependencies before offline checks. Preserve local IPC. Skip agent setup commands and use isolated home directories.

## First query

Which workspace packages directly import `@fixture/shared` in the [fixture](../fixtures/typescript-monorepo/)?

- **Codebase Index** · Request [`impact_of`](https://github.com/denfry/codebase-index/blob/v2.1.3/src/codebase_index/mcp/server.py#L222-L245) with target `packages/shared/index.ts`, direction `up`, depth `1`. Verify that results distinguish imports from other references.
- **Codebase Memory MCP** · Inspect the indexed nodes and use [`query_graph`](https://github.com/DeusData/codebase-memory-mcp/blob/v0.13.0/README.md) to follow one incoming `IMPORTS` edge. Confirm how workspace aliases resolve before fixing the query.

Map importer files to their nearest workspace manifests and deduplicate package names. Compare against the [answer key](../ROADMAP.md#2-define-the-fixture). Record unsupported semantics separately from wrong answers.

## Codebase Index results

Run `npm run check:cbi` to reproduce with v2.1.3. The [adapter](../src/adapters/codebase-index.ts) supports npm workspaces with a single file export. It maps one-hop impact results to the nearest workspace manifest.

| Target | Expected direct importers | Returned candidates |
| --- | --- | --- |
| shared | components, database | components, database |
| components | desktop, web | desktop, web |
| database | desktop | desktop |
| shared after database reads `normalize.name` without calling it | components, database | components |

**Partial support.** The original matches came from call edges. The modified fixture retained the import but lost one result. Score this operation separately from exact import queries.

## Codebase Memory results

Run `npm run check:cbm` with v0.13.0. The [adapter](../src/adapters/codebase-memory.ts) queries incoming edges to a single exported file. It reports `CALLS` separately. A successful query can return an incorrect empty set.

| Fixture without node_modules | Expected importers | IMPORTS | CALLS |
| --- | --- | --- | --- |
| shared | components, database | None | components, database |
| components | desktop, web | None | desktop, web |
| database | desktop | None | desktop |
| shared when database reads normalize.name | components, database | None | components |
| Same case with database importing ../shared/index | components, database | database | Untested |

The graph contained no `IMPORTS` edges on the original fixture. Changing the database import from `@fixture/shared` to a relative path recovered that edge. With npm workspace links installed, the same query still missed both direct importers of shared. Both call-based modes returned both packages with and without links. The [E04/E05 regression check](../tests/integration/workspace-links.test.ts) verifies these observations, including the incorrect empty result.

Removing `.toUpperCase()` from the heading function reduced unresolved calls from one to zero. Removing `.trim()` alone had no effect.

## Automated comparison

After both setup scripts, run `npm run benchmark:tools` with local socket access. The runner tests [seven scenarios](../fixtures/README.md#correctness-scenarios) × three query modes × three repetitions. Each mode gets a fresh index per fixture variant.

JSON files under `.benchmark/results/` include fixture hashes, versions, timings, response bytes, and package differences. Only three exact direct-import answers earn a pass. Impact and call candidates remain partial. Execution errors set a nonzero exit code. Incorrect answers are benchmark findings.

## Measurement

Start timing before the first CLI or server launch with an empty cache. Record time to a query-ready MCP session, including startup. Measure three identical queries separately. Verify the fixture alone was indexed and record the discovered schemas before comparing results.

## Adding a third tool

Keep the [adapter lifecycle](../src/adapters/benchmark-adapter.ts), isolated workspaces, CLI and MCP clients, and [scoring rules](../src/evaluator.ts). A new adapter alone cannot join the full suite. The runners share a registry. The suite forwards selected tool IDs to each runner.

| Area | Current constraint | Change |
| --- | --- | --- |
| [Capabilities](../src/types/capabilities.ts) | Only direct importers are declared. | Map B01–B25 to required operations. Distinguish unsupported operations, partial evidence and failed runs. |
| [Retrieval](../src/retrieval.ts) and [boundaries](../src/boundaries.ts) | Two concrete adapters determine MCP queries and response parsing. | Move symbol, dependency, snippet and diff translation into adapters. Keep fixtures and scoring shared. |
| [Resources](../src/resources.ts) | The sampler requires macOS. | Each primary mode now supplies its storage path and optional daemon. |
| [Suite](../src/common-suite.ts) | Six scripts run in sequence. | Use the [shared selection](common-benchmarks.md#repeat-the-suite) and create fresh adapters per run. |
| [Common report](../src/common-report.ts) | Columns follow the selected tools and their registered modes. | The manifest records each mode and version. Results match by mode ID. |

Treat Codebase Memory Imports and Calls as two modes of one tool. Preserve separate scores. Calls and impact remain indirect evidence for direct imports.

**Readiness check** · Run one tool, both existing tools and a third test adapter in different orders. Verify stable scores, correct version labels and explicit skips for unsupported operations. Reject missing or duplicate results for scheduled probes.

## Benchmark capabilities

The [matrix](../src/benchmark-capabilities.ts) maps each probe to required operations. `benchmarkSupport(id, profile, runtime)` returns support, evidence, missing operations and reasons. Runtime discovery can rule out a declared importer query.

| Status | Meaning |
| --- | --- |
| Supported | The adapter can attempt the probe with direct evidence. |
| Partial | The probe uses indirect evidence, such as calls for imports or file paths for affected apps. |
| Unsupported | The selected mode lacks a required operation. |

A mismatch or timeout remains a measured result. Codebase Index and Codebase Memory can attempt B01–B25. Memory Calls covers B14–B19 as a diagnostic mode. B25 checks symbol visibility only.

## Tool registry

[Tool configuration](../src/tool-config.ts) defines IDs, version pins and storage paths. Setup scripts and adapters read the same pins.

The [registry](../src/tool-registry.ts) pairs each query mode with a capability profile, label and fresh adapter factory. Resource, retrieval and boundary probes use primary modes. Correctness, freshness, workspace changes and offline checks also run Memory Calls.

## TokenSave

[TokenSave v7.19.1](https://github.com/tokensave-dev/tokensave-cli/releases/tag/v7.19.1) · [MIT](https://github.com/tokensave-dev/tokensave-cli/blob/v7.19.1/LICENSE) · macOS on Apple Silicon

Run `npm run setup:tokensave`. The installer verifies the [published SHA-256](https://api.github.com/repos/tokensave-dev/tokensave-cli/releases/tags/v7.19.1) before extraction and checks the binary version. The archive and executable stay under `.benchmark/tokensave/`. Setup leaves agent settings unchanged.

### MCP discovery

Run `npm run check:tokensave` after setup. The check starts `tokensave serve` in a disposable E04 workspace with telemetry disabled. Version 7.19.1 exposed 12 operations initially and 91 after `tokensave_more` with `area=all` and a second `tools/list`.

- Search returned the definition and two import references. Passing the definition ID to `tokensave_body` reproduced the full `normalize` source.
- The check validates status, imports, impact and diff response fields. It checks rename parameters without executing a rename.
- The unlinked workspace produced zero graph edges. The database module returned no dependencies despite importing shared. Verify module identifiers and linked workspaces before scoring dependency accuracy.

### TokenSave adapter

Run `npm run benchmark:retrieval -- --tools tokensave`. The adapter uses `tokensave_diff_context` for one-hop consumer candidates. These count as partial impact evidence. For B09–B10, RepoMind supplies the changed path from Git. Search and body queries use JSON and symbol IDs.

B06–B07 and B20–B24 remain unsupported in the adapter pending verified forward edges. The boundary runner still checks sibling symbol isolation and ignored files.

### Benchmark plan

| Probes | What to verify |
| --- | --- |
| B01–B04 | Measure startup through MCP readiness and locate index files and worker processes. |
| B05, B11–B13 | Find a symbol with `tokensave_search`, retrieve its source with `tokensave_node` and repeat the lookup. |
| B06–B08, B21–B24 | Check whether `tokensave_imports` returns resolved file edges in both directions. |
| B09–B10 | Separate changed files from affected consumers in `tokensave_diff_context`. |
| B14–B19 | Test automatic updates before manual `tokensave sync`. Verify restart persistence and offline queries. |
| B20, B25 | Test cross-repository edges separately from multi-root search. Check ignored symbol visibility. |

Set `TOKENSAVE_TELEMETRY=off` to disable the shared counter. Version checks are separate. Block network access during B19.

**Rename test** · Preview a rename with two unrelated symbols sharing a name. Check proposed edits against the expected binding without applying them.

## Dependency Cruiser

Run `npm run setup:dependency-cruiser` with Node 24. The local CLI is `.benchmark/dependency-cruiser/node_modules/.bin/depcruise`.

Run `npm run check:dependency-cruiser` to verify version 18.9.1 on disposable TypeScript fixtures.

| Scenario | Resolved file edges | Unresolved imports |
| --- | ---: | ---: |
| E04 · Unlinked workspaces | 0 | 5 |
| E03 · One relative import | 1 | 4 |
| E05 · Linked workspaces | 5 | 0 |

A test rule flagged the desktop import of database in E05. Removing that import cleared the warning and preserved the other four edges. A clean rule report alone cannot establish that all imports resolved.

Run `npm run benchmark:common -- --tools dependency-cruiser`. Each scan builds an in-memory graph from CLI JSON. Startup includes the scan. Lookup timings and response sizes cover local traversal and serialized paths. Offline refresh runs a new scan. Persistent storage, restart and automatic freshness checks are unsupported in this mode.

The adapter keeps unresolved specifiers separate from file edges. A named import of the target that fails resolution makes the consumer answer partial. The reason includes the source path and specifier.

## CodeGraph MCP

Run `npm run setup:codegraph-mcp`. The [StarQuant fork](https://github.com/StarQuant/codegraph-mcp) directs npm users to `@colbymchenry/codegraph`. We use the upstream package at the fork's declared version, 1.4.1. The installer skips agent configuration.

Run `npm run check:codegraph-mcp` to compare automatic updates with `--no-watch`. The adapter runs `init`, checks `status --json`, then queries `codegraph_node` and `codegraph_search` over MCP. Explicit refresh uses `sync`. Restart timing includes a 250 ms daemon shutdown delay.

In the fixture check, the watcher warned about stale data two seconds after an edit and then recovered. With watching disabled, the same query silently returned the old consumers until manual sync.

## CodeScale MCP

Run `npm run setup:codescale` on Apple Silicon with macOS command line tools. The installer verifies the local Go toolchain archive and builds [revision be019f25f081](https://github.com/syphon1c/code-scale-mcp/commit/be019f25f081fd7a44ede302cd274e4bc89689ed). Check the embedded Go module revision because the CLI reports `dev`.

Set `CODE_INDEX_PATH` to an absolute, writable directory for each benchmark run. CodeScale opens its storage before accepting stdio connections. A storage error closes the connection and writes the cause to stderr.

The pinned server exposed 15 MCP operations. On the TypeScript fixture, `index_folder` indexed five files and three symbols with AI summaries disabled. `search_symbols` found `normalize` in `packages/shared/index.ts`. Passing its ID to `get_symbol` returned the function body and signature but omitted the source file’s `export` keyword. The server exposed no direct importer query.

## CodeGraph

Run `npm run setup:codegraph` on macOS with Apple Silicon. The installer verifies the [native server](https://github.com/codegraph-ai/CodeGraph/releases/tag/v0.21.0) under `.benchmark/codegraph/`. This is separate from the CodeGraph MCP npm package.

CodeGraph 0.21.0 runs with `--mcp --graph-only`. The registered mode benchmarks structural function search and source retrieval using symbol locations. The security profile listed zero operations on this build. A cross-session memory probe could not store its initial record because the server reported an uninitialized memory manager. Run `node scripts/check-codegraph-memory.ts` to reproduce.
