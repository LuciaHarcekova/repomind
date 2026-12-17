# Results summary

## What did we measure on MongoDB Compass?

| Question | Compass result |
| --- | --- |
| Can tools index Compass and find functions offline? | **Yes for CodeGraph and CodeGraph MCP.** With the tools installed, the pinned checkout cached locally, and IP networking blocked, each built a fresh index and found all three expected files. CodeGraph MCP returned one additional candidate for `extractCollectionStats`. |
| Did the agent use fewer input tokens? | On T04, the static graph run used **23,454 fewer input tokens (20.4%)** than baseline. The Codebase Index configuration used **20,779 fewer (18.0%)**, but its trace recorded zero MCP calls. Each configuration ran once. |
| Did all three agents find the correct answer? | Yes for T04. All traced the create-index action to the MongoDB driver write. |
| What remains unmeasured on Compass? | Offline index refresh after edits, offline diff impact, token savings from the TokenSave tool, actual charges, and repeated accuracy and savings across tasks. |

Reproduce the offline check on macOS with the pinned snapshot cached locally:

```sh
/usr/bin/sandbox-exec -f scripts/offline.sb node scripts/check-compass-symbols.ts
```

The token counts below came from separate online Codex sessions.

## Seven-tool fixture results

| Question | Observed result |
| --- | --- |
| Which tool found direct, transitive, and reverse dependencies? | Dependency Cruiser matched all three expected sets on the relative-import fixture. |
| How quickly did the graph reflect edits? | CodeGraph MCP reflected import removal and restoration in about 2.25 seconds each. |
| Could a search reveal a Git-ignored definition? | CodeGraph and CodeScale returned the ignored symbol. Four other symbol search modes hid it. |
| Could a tool follow a dependency into a sibling Git repository? | Both tested modes missed the edge. |

[Full seven-tool matrix](docs/common-results.md) · [Test questions](TESTING.md#fixture-test-questions)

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

## What is missing

**0 of 45 controlled runs scored.** The three T04 sessions above were exploratory. The pilot covers five tasks, three configurations, and three repetitions per task.

1. Record the Compass Electron trace for T05 and freeze the five prompts and verified answers. The runtime install was blocked by npm registry DNS failure and a missing cached dependency.
2. Run the randomized pilot, verify graph use from each trace, and score answers against the hidden keys.
3. Compare accuracy, completion, tokens, elapsed time, and cost per correct answer, including indexing overhead. Repeatable savings and an adoption decision remain open.

[Pilot tasks and scoring](TESTING.md#test-cases) · [Acceptance criteria](HYPOTHESES.md) · [Current recommendation](PROPOSAL.md)
