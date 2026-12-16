# Results summary

## Public Compass feasibility runs

On 16 December 2026, Codex (`gpt-6.2-astra`, medium reasoning, fresh read-only sessions) answered T04 once per configuration at Compass commit `d59f2308f12ab05fb822b0f02a0a4a2eea6abb24`. All three identified the UI, `createRegularIndex`, and the driver call `coll.createIndex(spec, options)` in `packages/data-service/src/data-service-impl.ts:1112`.

| Configuration | Input tokens | Cached input (included) | Output tokens | Approx. elapsed | Observed graph use |
| --- | ---: | ---: | ---: | ---: | --- |
| A · Standard search | 115,147 | 94,033 | 1,996 | 73 s | None |
| B · Static package graph | 91,693 | 75,061 | 1,710 | 47 s | Shell commands referenced the graph |
| C · Codebase Index configured | 94,368 | 78,011 | 2,072 | 53 s | No MCP calls recorded |

Elapsed times use local JSONL creation and last-write timestamps. Codebase Index reported 3,454 indexed files and 9,990 symbols with zero parse failures. The static graph covered dependencies among `packages/*` manifests. B received an extra sentence identifying the graph. The sessions overlapped other local work. Actual account charges were unavailable. These three exploratory observations cannot establish repeatable savings or attribute C’s result to indexing.

## Direct Compass validation

CodeGraph and CodeGraph MCP found the expected files for `extractCollectionStats`, `createRegularIndex`, and `isReadyStatus` in isolated checkouts of the same commit. CodeGraph returned one file per query. CodeGraph MCP returned two for the first name and one for each remaining name. Run `node scripts/check-compass-symbols.ts` to reproduce.

## Controlled pilot

**Status** · 0 of 45 scored runs. The feasibility runs above used a single task without blind scoring.

| Configuration | Correct / attempted | Completed / attempted | Median input tokens | Median seconds | Cost per correct task |
| --- | --- | --- | --- | --- | --- |
| A · Baseline | — | — | — | — | — |
| B · Static graph | — | — | — | — | — |
| C · Codebase Index | — | — | — | — | — |
| D · Codebase Memory MCP | — | — | — | — | — |
| E · RepoMind | — | — | — | — | — |

Use one table per model and cache condition. A dash means unmeasured. Include failed attempts in totals.

| Candidate | Time IQR (s) | Failures / timeouts | Token / time / cost reductions | Break-even queries | Critical checks | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| B | — | — | — | — | — | — |
| C | — | — | — | — | — | — |

| Decision | Findings |
| --- | --- |
| Which setup preserved accuracy and completion? | — |
| Which tasks saved the most time or tokens? | — |
| Did savings cover indexing and updates? | — |
| Which changes produced stale answers? | — |
| What should we adopt, extend, or retest? | — |

Use the [scoring rules](TESTING.md#accuracy-scoring) and [acceptance criteria](HYPOTHESES.md). Record the commit, model, date, and cache condition with each table. Keep raw logs outside this repository.
