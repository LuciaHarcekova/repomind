# Common benchmarks

Run comparable queries against identical [fixtures](../fixtures/README.md). Score each operation separately using the [evaluation rules](evaluation.md). Record unsupported capabilities separately from incorrect answers.

## Coverage

| IDs | Test | Measure | Current coverage |
| --- | --- | --- | --- |
| B01–B04 | Cold start, index storage, memory, CPU | Ready time, disk bytes, peak RAM, CPU time | Ready time includes process startup |
| B05–B08 | Function lookup, direct, transitive and reverse dependencies | Precision, recall, F1, latency | Reverse importers only |
| B09–B10 | Files and applications affected by a Git diff | Missing and unexpected paths or apps | Planned |
| B11–B13 | Source retrieval, repeated query, related query | Relevant snippets, bytes, latency change | Repeated query timings only |
| B14–B17 | File edit, rename or deletion, branch switch, uncommitted changes | Time to a correct answer, stale responses | B14–B17 tested |
| B18 | Restart with an existing index | Correct answers, restart time, rebuild required | MCP sessions tested |
| B19 | Disable external network access | Local indexing, queries and updates | Tested on macOS |
| B20 | Two repositories | Cross-repository edges and isolation | Planned |
| B21–B24 | Cycles, TypeScript aliases, dynamic imports, workspace links | Correct edges per fixture | Linked and unlinked workspaces tested |
| B25 | Excluded files | Synthetic markers in index or responses | Planned |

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
