# Common benchmark results

2026-12-15T10:05:25.448Z · TypeScript monorepo fixture · macOS

| Probe | Codebase Index · Impact 2.1.3 | Codebase Memory · Imports 0.13.0 | Codebase Memory · Calls 0.13.0 |
| --- | --- | --- | --- |
| B01 Ready | 584 ms | 889 ms | Unsupported |
| B02 Index | 126976 bytes | 3211264 bytes | Unsupported |
| B03 Peak RSS | 71237632 bytes | 40681472 bytes | Unsupported |
| B04 CPU | 520 ms | 710 ms | Unsupported |
| B05 Function | Exact | Exact | Unsupported |
| B06 Direct | Exact (partial evidence) | Exact | Unsupported |
| B07 Transitive | Exact (partial evidence) | Mismatch | Unsupported |
| B08 Reverse | Exact (partial evidence) | Exact | Unsupported |
| B09 Affected files | Exact | Exact | Unsupported |
| B10 Affected apps | Exact (partial evidence) | Exact (partial evidence) | Unsupported |
| B11 Full source | Incomplete | Complete | Unsupported |
| B12 Repeat median | 1.63 ms (3/3 exact) | 12.67 ms (3/3 exact) | Unsupported |
| B13 Related function | Exact | Exact | Unsupported |
| B14 removal | timeout (partial evidence) | Unscored (baseline) | timeout (partial evidence) |
| B14 restoration | Unscored (removal unseen) (partial evidence) | Unscored (baseline) | Unscored (removal unseen) (partial evidence) |
| B15-delete | timeout (partial evidence) | timeout | timeout (partial evidence) |
| B15-move | timeout (partial evidence) | timeout | timeout (partial evidence) |
| B16-branch | timeout (partial evidence) | timeout | timeout (partial evidence) |
| B17-edit | timeout (partial evidence) | timeout | timeout (partial evidence) |
| B18 Restart | Exact, same timestamp (partial evidence) | Exact, same timestamp | Exact, same timestamp (partial evidence) |
| B19 Offline initial / refresh | Exact / Exact (partial evidence) | Exact / Exact | Exact / Exact (partial evidence) |
| B20 neighbor control | Exact (partial evidence) | Exact | Unsupported |
| B20 local control | Exact (partial evidence) | Exact | Unsupported |
| B20 Sibling definition hidden | Exact (partial evidence) | Exact | Unsupported |
| B20 Cross-repository edge | Mismatch (partial evidence) | Mismatch | Unsupported |
| B21 Cycle left → right | Exact (partial evidence) | Exact | Unsupported |
| B21 Cycle right → left | Exact (partial evidence) | Exact | Unsupported |
| B22 Path alias | Exact (partial evidence) | Exact | Unsupported |
| B23 Dynamic import | Exact (partial evidence) | Mismatch | Unsupported |
| B24 Workspace links | Exact (partial evidence) | Mismatch | Unsupported |
| B25 Ignored definition hidden | Exact | Exact | Unsupported |

B01–B04 show medians of three starts. Unsupported means the selected mode lacks a required operation.
Partial evidence includes impact, calls and applications inferred from file paths.
B25 checks symbol visibility only. See `docs/common-benchmarks.md` for methods and limitations.
