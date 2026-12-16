# Dependency correctness results

**All 63 paired answers reproduced. In the initial comparison, no operation found every direct importer across all seven scenarios.**

Two runs on 15 December 2026 used the [TypeScript fixture](../fixtures/README.md#correctness-scenarios) at `e076182`, Apple M2, macOS arm64, and Node 24.15.0. Each run used three fresh query modes with three repetitions per scenario. All 126 queries completed.

| Operation | Evidence | Exact per run | Mean recall | Mean F1 | Median ms, first / repeat |
| --- | --- | ---: | ---: | ---: | ---: |
| Codebase Index 2.1.3 · Impact | Partial | 15/21 | 80% | 86.7% | 1.61 / 1.62 |
| Codebase Memory 0.13.0 · Imports | Direct | 6/21 | 10% | 13.3% | 13.26 / 13.21 |
| Codebase Memory 0.13.0 · Calls | Partial | 15/21 | 80% | 86.7% | 13.20 / 13.19 |

Recall and F1 average the five scenarios where those scores were defined. Exact counts include the two empty-answer controls. Timings cover queries only.

## Findings

- **Workspace imports** · Installing npm workspace links left the results unchanged. All six exact answers from Imports came from the unused-package and commented-import controls.
- **Import without a call** · Impact and Calls missed database when it read `normalize.name`. Switching to a relative path recovered database in Imports, which still missed components.
- **Precision** · Imports returned packages in only one scenario. Its 100% precision there gives little information about coverage.

These findings apply to the pinned operations and fixture. Test additional repositories before recommending a tool.

## Reproduce

After [setup](tool-integrations.md), run `npm run benchmark:tools` twice. Compare the two JSON paths printed by the runner.

```sh
node scripts/verify-correctness.mjs <first.json> <second.json>
```

The verifier checks the seven hand-reviewed answers, recomputes scores, and compares fixture hashes, tool versions, and returned package sets. Timing differences are expected.

## TokenSave 7.19.1

On 16 December 2026, `npm run benchmark:tools -- --tools tokensave` returned **6/21 exact candidate sets**. All six expected no consumers. The adapter uses one-hop change impact as indirect evidence. Three repetitions per scenario agreed.

| Scenario | Expected consumers | Returned |
| --- | --- | --- |
| E01 | desktop | None |
| E02, E04, E05 | components, database | None |
| E03 | components, database | database |
| E11, E12 | None | None |

**Rename preview** · `npm run check:tokensave` targeted the shared `normalize` by symbol ID. The preview included **1/3 intended edits**. It renamed the definition in the diff, classified the import as text only and marked the call ambiguous. The unrelated definition and call were excluded from the diff. TokenSave reported it would refuse to apply the rename. All TypeScript files remained unchanged.

## Dependency Cruiser 18.9.1

On 16 December 2026, `npm run benchmark:tools -- --tools dependency-cruiser` matched **9/21 importer queries**. Each scenario ran three times. All 12 incomplete answers reported unresolved imports.

| Scenario | Expected | Returned |
| --- | --- | --- |
| E01 | desktop | None |
| E02, E04 | components, database | None |
| E03 | components, database | database |
| E05 | components, database | Both |
| E11, E12 | None | None |

**JSDoc** · Run `npm run check:dependency-cruiser`. A JavaScript file referenced a TypeScript type through a JSDoc import. The default configuration and `parser: 'tsc'` alone missed the edge. Setting `detectJSDocImports: true` found it with or without an explicit parser setting. All four configurations preserved the five existing imports. This check is separate from runtime importer scoring.

## CodeGraph MCP 1.4.1

On 16 December 2026, file dependents matched the expected packages in **21/21 queries** across seven fixture scenarios. These are partial results. Symbol references and calls can include files outside the direct import set. The adapter rejects truncated lists.
