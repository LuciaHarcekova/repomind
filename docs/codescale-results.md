# CodeScale MCP fixture results

2026-12-16T13:05:12.904Z · TypeScript monorepo fixture · macOS

| Probe | CodeScale MCP · Symbols be019f25f081 |
| --- | --- |
| B01 Ready | 24 ms |
| B02 Index | 90112 bytes |
| B03 Peak RSS | 180224 bytes |
| B04 CPU | 0 ms |
| B05 Function | Exact |
| B06 Direct | Unsupported |
| B07 Transitive | Unsupported |
| B08 Reverse | Unsupported |
| B09 Affected files | Unsupported |
| B10 Affected apps | Unsupported |
| B11 Full source | Incomplete |
| B12 Repeat median | 0.51 ms (3/3 exact) |
| B13 Related function | Exact |
| B14 removal | Unsupported |
| B14 restoration | Unsupported |
| B15-delete | Unsupported |
| B15-move | Unsupported |
| B16-branch | Unsupported |
| B17-edit | Unsupported |
| B18 Restart | Unsupported |
| B19 Offline initial / refresh | Unsupported |
| B20 neighbor control | Unsupported |
| B20 local control | Unsupported |
| B20 Sibling definition hidden | Unsupported |
| B20 Cross-repository edge | Unsupported |
| B21 Cycle left → right | Unsupported |
| B21 Cycle right → left | Unsupported |
| B22 Path alias | Unsupported |
| B23 Dynamic import | Unsupported |
| B24 Workspace links | Unsupported |
| B25 Ignored definition hidden | Mismatch |

B01–B04 show medians of three starts. Unsupported means the selected mode lacks a required operation.
Partial evidence includes impact, calls and applications inferred from file paths.
B25 checks symbol visibility only. See `docs/common-benchmarks.md` for methods and limitations.

## Language coverage

Run `node scripts/check-codescale-languages.ts` after CodeScale setup. Each file defines one function or method named `marker`. A single search returned symbols from all 13 languages listed in the pinned README. Eleven returned the exact name. C returned `marker(void)` and C++ returned `marker()`, so RepoMind’s exact-name lookup would miss both. The Scala file produced no search result.

## Measurement limits

The sampler polls every 20 ms. With a 24 ms median startup, it recorded 0 ms CPU and 176 KiB peak RSS. These samples are too sparse for a resource comparison. The ignored-file probe found the excluded symbol. The source probe returned the function body without its export keyword.
