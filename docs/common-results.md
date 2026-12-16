# Common benchmark results

2026-12-16T06:43:07.752Z · TypeScript monorepo fixture · macOS

| Probe | Codebase Index · Impact 2.1.3 | Codebase Memory · Imports 0.13.0 | TokenSave · Impact 7.19.1 | Dependency Cruiser · CLI snapshot 18.9.1 | Codebase Memory · Calls 0.13.0 |
| --- | --- | --- | --- | --- | --- |
| B01 Ready | 536 ms | 778 ms | 589 ms | 518 ms | Unsupported |
| B02 Index | 126976 bytes | 3211264 bytes | 516096 bytes | Unsupported | Unsupported |
| B03 Peak RSS | 74678272 bytes | 45907968 bytes | 22528000 bytes | 154058752 bytes | Unsupported |
| B04 CPU | 490 ms | 670 ms | 1090 ms | 520 ms | Unsupported |
| B05 Function | Exact | Exact | Exact | Unsupported | Unsupported |
| B06 Direct | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported |
| B07 Transitive | Exact (partial evidence) | Mismatch | Unsupported | Exact | Unsupported |
| B08 Reverse | Exact (partial evidence) | Exact | Exact (partial evidence) | Exact | Unsupported |
| B09 Affected files | Exact | Exact | Exact | Unsupported | Unsupported |
| B10 Affected apps | Exact (partial evidence) | Exact (partial evidence) | Exact (partial evidence) | Unsupported | Unsupported |
| B11 Full source | Incomplete | Complete | Complete | Unsupported | Unsupported |
| B12 Repeat median | 1.50 ms (3/3 exact) | 13.95 ms (3/3 exact) | 23.15 ms (3/3 exact) | Unsupported | Unsupported |
| B13 Related function | Exact | Exact | Exact | Unsupported | Unsupported |
| B14 removal | timeout (partial evidence) | Unscored (baseline) | Unscored (baseline) (partial evidence) | Unsupported | timeout (partial evidence) |
| B14 restoration | Unscored (removal unseen) (partial evidence) | Unscored (baseline) | Unscored (baseline) (partial evidence) | Unsupported | Unscored (removal unseen) (partial evidence) |
| B15-delete | timeout (partial evidence) | timeout | timeout (partial evidence) | Unsupported | timeout (partial evidence) |
| B15-move | timeout (partial evidence) | timeout | timeout (partial evidence) | Unsupported | timeout (partial evidence) |
| B16-branch | timeout (partial evidence) | timeout | on-time 90 ms (partial evidence) | Unsupported | timeout (partial evidence) |
| B17-edit | timeout (partial evidence) | timeout | timeout (partial evidence) | Unsupported | timeout (partial evidence) |
| B18 Restart | Exact, same timestamp (partial evidence) | Exact, same timestamp | Exact, same timestamp (partial evidence) | Unsupported | Exact, same timestamp (partial evidence) |
| B19 Offline initial / refresh | Exact / Exact (partial evidence) | Exact / Exact | Exact / Exact (partial evidence) | Exact / Exact | Exact / Exact (partial evidence) |
| B20 neighbor control | Exact (partial evidence) | Exact | Unsupported | Unsupported | Unsupported |
| B20 local control | Exact (partial evidence) | Exact | Unsupported | Unsupported | Unsupported |
| B20 Sibling definition hidden | Exact (partial evidence) | Exact | Unsupported | Unsupported | Unsupported |
| B20 Cross-repository edge | Mismatch (partial evidence) | Mismatch | Unsupported | Unsupported | Unsupported |
| B21 Cycle left → right | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported |
| B21 Cycle right → left | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported |
| B22 Path alias | Exact (partial evidence) | Exact | Unsupported | Exact | Unsupported |
| B23 Dynamic import | Exact (partial evidence) | Mismatch | Unsupported | Exact | Unsupported |
| B24 Workspace links | Exact (partial evidence) | Mismatch | Unsupported | Exact | Unsupported |
| B25 Ignored definition hidden | Exact | Exact | Exact | Unsupported | Unsupported |

B01–B04 show medians of three starts. Unsupported means the selected mode lacks a required operation.
Partial evidence includes impact, calls and applications inferred from file paths.
B25 checks symbol visibility only. See `docs/common-benchmarks.md` for methods and limitations.
