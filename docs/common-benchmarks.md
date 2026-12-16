# Common benchmarks

Run comparable queries against identical [fixtures](../fixtures/README.md). Score each operation separately using the [evaluation rules](evaluation.md). Record unsupported capabilities separately from incorrect answers.

## Repeat the suite

After [setup](tool-integrations.md) on macOS, choose the tools to run.

```sh
npm run benchmark:common -- --tools codebase-index
npm run benchmark:common -- --tools codebase-memory
npm run benchmark:common -- --tools all
```

Omitting `--tools` runs all registered tools. Use comma-separated IDs for a subset. Each tool runs once per scheduled repetition in registry order. Memory includes its Calls diagnostic for freshness, workspace changes and offline checks.

The six scripts run sequentially. Each run saves a Markdown comparison and a manifest of raw JSON paths under `.benchmark/common/<timestamp>/`.

Regenerate a report from the repository root with `node src/common-report.ts .benchmark/common/<timestamp>/manifest.json`. Keep the referenced JSON files.

## Reading the report

New manifests save each mode’s ID, tool, version, label and capability profile. Columns follow the recorded order. Older manifests use the current registry and recorded resource versions.

- **Unsupported** means the mode lacks a required operation.
- **Partial evidence** flags indirect measurements, even when the answer matches.
- **Unscored** means the baseline or preceding change prevented evaluation.
- Missing or duplicate scheduled results and conflicting versions stop report generation.

## Four-tool comparison · 16 December 2026

[Full results](common-results.md) · TypeScript fixture at `7e4e3c2` · Node 24.15.0 · macOS arm64

- Dependency Cruiser matched direct, transitive and reverse dependencies with relative imports. It also matched both cycle edges, the alias, dynamic import and linked workspace edges. [Unlinked imports remained incomplete](correctness-results.md#dependency-cruiser-1891).
- Dependency Cruiser had the shortest median startup (518 ms) and highest sampled peak RSS (147 MiB). Its 11 applicable benchmarks include offline rescans. The CLI snapshot has no live watcher or persistent session.
- TokenSave matched the clean rebuild after a branch switch in 90 ms. Its delete, move and uncommitted edit checks timed out after 10 seconds. The other live modes timed out on all four changes. Each change ran once per mode.
- TokenSave and Memory Imports missed the initial workspace consumers in B14. Their automatic import removal checks remain unscored. All modes returned the expected candidates after explicit offline refresh with relative imports.
- TokenSave had the lowest sampled peak RSS and the slowest repeated lookup. All three tools returned three correct repeat answers. TokenSave and Codebase Memory returned the full function body.
- TokenSave impact is indirect evidence. Its adapter lacks verified forward dependencies, leaving B06–B07 and B20–B24 unsupported. All three B20 symbol controls matched, but the cross-repository edge was untested.

The two-tool observations below are from 15 December 2026.

## Coverage

| IDs | Test | Measure | Current coverage |
| --- | --- | --- | --- |
| B01–B04 | Cold start, index storage, memory, CPU | Ready time, disk bytes, peak RAM, CPU time | Tested on macOS |
| B05–B08 | Function lookup, direct, transitive and reverse dependencies | Precision, recall, F1, latency | Relative imports tested |
| B09–B10 | Files and applications affected by a Git diff | Missing and unexpected paths or apps | Database edit tested |
| B11–B13 | Source retrieval, repeated query, related query | Relevant snippets, bytes, latency change | Source, repeat and follow-up tested |
| B14–B17 | File edit, rename or deletion, branch switch, uncommitted changes | Time to a correct answer, stale responses | B14–B17 tested |
| B18 | Restart with an existing index | Correct answers, restart time, rebuild required | MCP sessions tested |
| B19 | Disable external network access | Local indexing, queries and updates | Tested on macOS |
| B20 | Two repositories | Cross-repository edges and isolation | Tested |
| B21–B24 | Cycles, TypeScript aliases, dynamic imports, workspace links | Correct edges per fixture | Tested |
| B25 | Excluded files | Ignored symbol in lookup responses | Tested |

## First experiment · B14

**Does a running tool notice a changed import without a manual refresh?**

1. Index a disposable copy once. Query the direct importers of `@fixture/shared`. Expect `components` and `database`.
2. In `packages/database/index.ts`, remove the import and return a literal from `readLabel`. Preserve the manifest. Expect only `components`.
3. Query immediately after saving, then every 250 ms for up to 10 seconds. Record elapsed time, answers, warnings and errors.
4. Restore the original file and repeat. Both importers should reappear.
5. Check each state against the TypeScript reference and a separate clean index of the same files.

Report the first correct response confirmed by the next poll. The pilot target is **5 seconds** per edit. Record timeouts separately from slow updates.

If the initial answer is wrong, report the baseline mismatch and leave freshness unscored. A stale warning counts as detection. Only a correct answer counts as recovery. Keep automatic updates, manual refreshes and call-based estimates separate.

## B14 results

Run `npm run benchmark:freshness` after [setup](tool-integrations.md). JSON under `.benchmark/freshness/` records each poll and the clean rebuilds.

| Operation | Baseline | Import removal | Clean rebuild after removal |
| --- | --- | --- | --- |
| Codebase Index 2.1.3 · Impact | Matched | 40/40 old answers | Matched |
| Codebase Memory 0.13.0 · Imports | Empty | Unscored | Empty |
| Codebase Memory 0.13.0 · Calls | Matched | 40/40 old answers | Matched |

On 15 December 2026 both diagnostic modes timed out without a stale warning in the query responses. Restoration was unscored because neither mode observed removal. The direct import operation missed the baseline, so direct import freshness remains unknown.

The same results held with the edited file untracked and staged in a newly initialized Git fixture without a commit. These checks cover active MCP sessions with no manual refresh or separately launched watcher.

## Git workspace changes · B15–B17

Run `npm run benchmark:changes` after [setup](tool-integrations.md). Each check uses two disposable Git repositories. One session stays open during the change. The other builds a fresh index after the same change.

The fixture uses relative imports so all three operations can establish a baseline. Initially, components, database, and desktop import shared. Components and database remain unchanged throughout.

| Case | Action | Expected change |
| --- | --- | --- |
| B15-delete | Delete desktop’s consumer file | Remove desktop |
| B15-move | Move that file to web without changing its contents | Replace desktop with web |
| B16-branch | Switch to a branch committed without the import | Remove desktop |
| B17-edit | Remove the import in an unstaged edit | Remove desktop |

The B14 timing rules apply. Inspect polls, reference sets, and clean rebuilds in `.benchmark/freshness/changes-*.json`. A timeout means no confirmed recovery within 10 seconds.

**15 December 2026** · All 12 baselines and all 12 clean rebuilds matched the reference. Every live poll returned the previous package set. No operation recovered within 10 seconds or surfaced a stale warning through the adapter.

This covers Codebase Index 2.1.3 impact and Codebase Memory MCP 0.13.0 imports and calls in the tested sessions. Dedicated watcher configurations and explicit refresh commands remain untested.

## Persistence and offline operation

After [setup](tool-integrations.md), run `npm run benchmark:offline` on macOS. The [profile](../scripts/offline.sb) blocks IP connections while allowing Unix sockets. IPv4 and IPv6 loopback probes must report permission errors before testing starts.

B18 closes and reopens the MCP connection without requesting a rebuild. B19 covers initial indexing, reverse dependency queries, and explicit refresh after removing the database import. The fixture uses relative imports. JSON results are saved in `.benchmark/offline/`.

| Operation | Reconnect (ms) | Explicit refresh (ms) | Evidence |
| --- | ---: | ---: | --- |
| Codebase Index 2.1.3 | 441 | 178 | Impact |
| Codebase Memory 0.13.0 | 1819 | 329 | Imports |
| Codebase Memory 0.13.0 | 1815 | 321 | Calls |

On 15 December 2026 all nine package sets matched the reference. Each index timestamp survived reconnection. Impact and calls remain indirect evidence. Timings are single observations. Reconnect includes session shutdown and startup.

Codebase Index used `update --all`. Codebase Memory received another `index_repository` request. These checks cover prepared installations and MCP session restarts. They do not establish automatic refresh, daemon restart, or machine reboot behavior.

## Resource consumption

Run `npm run benchmark:resources` on macOS after [setup](tool-integrations.md). JSON under `.benchmark/resources/` includes individual runs and medians.

Medians of three fresh indexes per tool on the unlinked TypeScript fixture, Apple M2, 15 December 2026.

| Tool | Ready (ms) | Project index (KiB) | Total cache (KiB) | Peak RSS (MiB) | CPU time (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codebase Index 2.1.3 | 532 | 124 | 124 | 69.7 | 460 |
| Codebase Memory MCP 0.13.0 | 795 | 3,136 | 3,641 | 42.9 | 690 |

Ready time includes process startup and indexing. Storage counts logical file sizes after shutdown. Total cache includes the project index, auxiliary databases and logs. Installed tools and parser downloads are excluded.

The sampler reads macOS process counters with a 20 ms pause between snapshots. It tracks tool descendants and newly detached Codebase Memory processes matching the local binary. CPU time sums the last observed counters. Peak RSS sums simultaneous resident memory. Sampling can miss short-lived workers and peaks, and shared memory can count more than once. Run without other launches of the same tools. These measurements describe the fixture only.

## Dependency and context retrieval

Run `npm run benchmark:retrieval` after [setup](tool-integrations.md). Results go to `.benchmark/retrieval/`. The disposable fixture uses relative imports and one entry file per package. A tracked change to the database label is present before indexing.

| Test | Codebase Index 2.1.3 | Codebase Memory 0.13.0 |
| --- | --- | --- |
| B05 · Locate normalize | Correct file, 6.58 ms | Correct file, 13.20 ms |
| B06 · Desktop dependencies | Both impact candidates | Both imports |
| B07 · Desktop → shared in two hops | Found via impact | Missed in one query, found via two steps |
| B08 · Direct consumers of shared | Both impact candidates | Both importers |
| B09 · Affected files excluding changed source | Desktop entry only | Desktop entry only |
| B10 · Apps derived from B09 paths | Desktop only | Desktop only |
| B11 · Complete normalize source | Incomplete, 1,087 response bytes | Complete, 512 response bytes |
| B12 · Three repeat lookups | All exact, median 1.51 ms | All exact, median 14.06 ms |
| B13 · Locate related heading function | Correct file | Correct file |

Observed 15 December 2026. B11 uses raw `search_code` results versus `get_code_snippet` with the qualified name discovered in B05. Bytes exclude the earlier lookup. These operations serve different purposes. B12 and B13 measure same-session retrieval. Timing alone cannot establish cache reuse.

## Repository boundaries

Run `npm run benchmark:boundaries` after setup. JSON results go to `.benchmark/boundaries/`.

| Probe | Codebase Index 2.1.3 | Codebase Memory 0.13.0 |
| --- | --- | --- |
| B20 · Local and sibling definitions | Isolated | Isolated |
| B20 · Relative import across Git roots | Missing | Missing |
| B21 · Two-file cycle | Both edges | Both edges |
| B22 · TypeScript path alias | Found | Found |
| B23 · Literal dynamic import | Found | Missing |
| B24 · Linked workspace imports | 2/2 | 0/2 |
| B25 · Git-ignored function | Hidden | Hidden |

Observed 15 December 2026 on two disposable repositories indexed separately. Codebase Index uses one-hop impact as indirect evidence. Codebase Memory queries IMPORTS. B21 checks edges only. B25 checks symbol visibility only. Stored data and other search endpoints remain unverified.
