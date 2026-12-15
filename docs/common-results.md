# Common benchmark results

2026-12-15T10:05:25.448Z · TypeScript monorepo fixture · macOS

| Probe | Codebase Index 2.1.3 | Codebase Memory 0.13.0 | Memory calls |
| --- | --- | --- | --- |
| B01 Ready | 584 ms | 889 ms | — |
| B02 Index | 126976 bytes | 3211264 bytes | — |
| B03 Peak RSS | 71237632 bytes | 40681472 bytes | — |
| B04 CPU | 520 ms | 710 ms | — |
| B05 Function | Exact | Exact | — |
| B06 Direct | Exact | Exact | — |
| B07 Transitive | Exact | Mismatch | — |
| B08 Reverse | Exact | Exact | — |
| B09 Affected files | Exact | Exact | — |
| B10 Affected apps | Exact | Exact | — |
| B11 Full source | Incomplete | Complete | — |
| B12 Repeat median | 1.63 ms (3/3 exact) | 12.67 ms (3/3 exact) | — |
| B13 Related function | Exact | Exact | — |
| B14 removal | timeout | Unscored (baseline) | timeout |
| B14 restoration | Unscored (removal unseen) | Unscored (baseline) | Unscored (removal unseen) |
| B15-delete | timeout | timeout | timeout |
| B15-move | timeout | timeout | timeout |
| B16-branch | timeout | timeout | timeout |
| B17-edit | timeout | timeout | timeout |
| B18 Restart | Exact, same timestamp | Exact, same timestamp | Exact, same timestamp |
| B19 Offline initial / refresh | Exact / Exact | Exact / Exact | Exact / Exact |
| B20 neighbor control | Exact | Exact | — |
| B20 local control | Exact | Exact | — |
| B20 Sibling definition hidden | Exact | Exact | — |
| B20 Cross-repository edge | Mismatch | Mismatch | — |
| B21 Cycle left → right | Exact | Exact | — |
| B21 Cycle right → left | Exact | Exact | — |
| B22 Path alias | Exact | Exact | — |
| B23 Dynamic import | Exact | Mismatch | — |
| B24 Workspace links | Exact | Mismatch | — |
| B25 Ignored definition hidden | Exact | Exact | — |

B01–B04 show medians of three starts. A dash means no separate measurement.
Codebase Index impact and Memory calls are indirect dependency evidence.
B25 checks symbol visibility only. See `docs/common-benchmarks.md` for methods and limitations.
