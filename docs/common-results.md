# B01–B25 results on the synthetic TypeScript fixture

2026-12-16T13:18:49.882Z · TypeScript monorepo fixture · macOS

[All results, including the MongoDB Compass runs](../RESULTS.md)

| Probe | Codebase Index · Impact 2.1.3 | Codebase Memory · Imports 0.13.0 | TokenSave · Impact 7.19.1 | Dependency Cruiser · CLI snapshot 18.9.1 | CodeGraph MCP · Dependents 1.4.1 | CodeScale MCP · Symbols be019f25f081 | CodeGraph · Structural symbols 0.21.0 | Codebase Memory · Calls 0.13.0 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B01 Ready | 626 ms | 1061 ms | 886 ms | 563 ms | 726 ms | 24 ms | 22 ms | Unsupported |
| B02 Index | 126976 bytes | 3211264 bytes | 516096 bytes | Unsupported | 159744 bytes | 90112 bytes | Unsupported | Unsupported |
| B03 Peak RSS | 73728000 bytes | 47874048 bytes | 28688384 bytes | 155680768 bytes | 394280960 bytes | 180224 bytes | 229376 bytes | Unsupported |
| B04 CPU | 510 ms | 760 ms | 1110 ms | 550 ms | 1070 ms | 0 ms | 0 ms | Unsupported |
| B05 Function | Exact | Exact | Exact | Unsupported | Exact | Exact | Exact | Unsupported |
| B06 Direct | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B07 Transitive | Exact (partial evidence) | Mismatch | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B08 Reverse | Exact (partial evidence) | Exact | Exact (partial evidence) | Exact | Exact (partial evidence) | Unsupported | Unsupported | Unsupported |
| B09 Affected files | Exact | Exact | Exact | Unsupported | Exact | Unsupported | Unsupported | Unsupported |
| B10 Affected apps | Exact (partial evidence) | Exact (partial evidence) | Exact (partial evidence) | Unsupported | Exact (partial evidence) | Unsupported | Unsupported | Unsupported |
| B11 Full source | Incomplete | Complete | Complete | Unsupported | Complete | Incomplete | Complete | Unsupported |
| B12 Repeat median | 1.37 ms (3/3 exact) | 14.04 ms (3/3 exact) | 23.46 ms (3/3 exact) | Unsupported | 0.46 ms (3/3 exact) | 0.47 ms (3/3 exact) | 0.12 ms (3/3 exact) | Unsupported |
| B13 Related function | Exact | Exact | Exact | Unsupported | Exact | Exact | Exact | Unsupported |
| B14 removal | timeout (partial evidence) | Unscored (baseline) | Unscored (baseline) (partial evidence) | Unsupported | on-time 2252 ms (partial evidence) | Unsupported | Unsupported | timeout (partial evidence) |
| B14 restoration | Unscored (removal unseen) (partial evidence) | Unscored (baseline) | Unscored (baseline) (partial evidence) | Unsupported | on-time 2254 ms (partial evidence) | Unsupported | Unsupported | Unscored (removal unseen) (partial evidence) |
| B15-delete | timeout (partial evidence) | timeout | timeout (partial evidence) | Unsupported | on-time 2254 ms (partial evidence) | Unsupported | Unsupported | timeout (partial evidence) |
| B15-move | timeout (partial evidence) | timeout | timeout (partial evidence) | Unsupported | on-time 2252 ms (partial evidence) | Unsupported | Unsupported | timeout (partial evidence) |
| B16-branch | timeout (partial evidence) | timeout | on-time 93 ms (partial evidence) | Unsupported | on-time 2252 ms (partial evidence) | Unsupported | Unsupported | timeout (partial evidence) |
| B17-edit | timeout (partial evidence) | timeout | timeout (partial evidence) | Unsupported | on-time 2253 ms (partial evidence) | Unsupported | Unsupported | timeout (partial evidence) |
| B18 Restart | Exact, same timestamp (partial evidence) | Exact, same timestamp | Exact, same timestamp (partial evidence) | Unsupported | Exact, same timestamp (partial evidence) | Unsupported | Unsupported | Exact, same timestamp (partial evidence) |
| B19 Offline initial / refresh | Exact / Exact (partial evidence) | Exact / Exact | Exact / Exact (partial evidence) | Exact / Exact | Exact / stale (partial evidence) | Unsupported | Unsupported | Exact / Exact (partial evidence) |
| B20 neighbor control | Exact (partial evidence) | Exact | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported |
| B20 local control | Exact (partial evidence) | Exact | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported |
| B20 Sibling definition hidden | Exact (partial evidence) | Exact | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported |
| B20 Cross-repository edge | Mismatch (partial evidence) | Mismatch | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported |
| B21 Cycle left → right | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B21 Cycle right → left | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B22 Path alias | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B23 Dynamic import | Exact (partial evidence) | Mismatch | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B24 Workspace links | Exact (partial evidence) | Mismatch | Unsupported | Exact | Unsupported | Unsupported | Unsupported | Unsupported |
| B25 Ignored definition hidden | Exact | Exact | Exact | Unsupported | Exact | Mismatch | Mismatch | Unsupported |

B01–B04 show medians of three starts. Unsupported means the selected mode lacks a required operation.
Partial evidence includes impact, calls and applications inferred from file paths.
B25 checks symbol visibility only. See `docs/common-benchmarks.md` for methods and limitations.
