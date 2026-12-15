# Common benchmarks

Run comparable queries against identical [fixtures](../fixtures/README.md). Score each operation separately using the [evaluation rules](evaluation.md). Record unsupported capabilities separately from incorrect answers.

## Coverage

| IDs | Test | Measure | Current coverage |
| --- | --- | --- | --- |
| B01–B04 | Cold start, index storage, memory, CPU | Ready time, disk bytes, peak RAM, CPU time | Ready time includes process startup |
| B05–B08 | Function lookup, direct, transitive and reverse dependencies | Precision, recall, F1, latency | Reverse importers only |
| B09–B10 | Files and applications affected by a Git diff | Missing and unexpected paths or apps | Planned |
| B11–B13 | Source retrieval, repeated query, related query | Relevant snippets, bytes, latency change | Repeated query timings only |
| B14–B17 | File edit, rename or deletion, branch switch, uncommitted changes | Time to a correct answer, stale responses | Planned |
| B18 | Restart with an existing index | Correct answers, restart time, rebuild required | Codebase Memory graph counts verified across sessions |
| B19 | Disable external network access | Local indexing, queries and updates | Planned |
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
