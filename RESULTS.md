# RepoMind benchmark results

**B01–B25 ran on a synthetic TypeScript monorepo.** The fixture is a small example repository with known answers. The public MongoDB Compass runs covered offline symbol lookup and one Codex engineering task.

[Fixture definition](fixtures/README.md) · [Test questions and pilot plan](TESTING.md) · [Scoring rules](docs/evaluation.md) · [Recommendation](PROPOSAL.md)

## How much evidence is there?

| Evidence | Sample and scoring | What it establishes |
| --- | --- | --- |
| [Fixture · Full B01–B25 tool matrix](docs/common-results.md) | Seven tools on a synthetic TypeScript monorepo. Codebase Memory has two query modes. For B20–B25, the runner compared each returned path set with the expected set once per applicable query. [Returned paths](docs/boundary-observations.md) | Whether a specific tool operation handled that fixture. Unsupported cells have no correctness score. Partial evidence uses an indirect operation such as impact analysis. |
| [Fixture · Repeated dependency checks](docs/correctness-results.md) | In the initial comparison, two runs of seven scenarios × three modes × three queries yielded 126 answers. All 63 paired answers agreed across runs. | Repeatability on those inputs. An incorrect answer can also repeat. |
| [Offline Compass lookup](#direct-compass-validation) | Two tools searched for three known functions at one pinned commit. | Both found all three expected files. Other tasks and repositories may behave differently. |
| [Compass · Agent comparison](#agent-speed-and-token-savings) | One Compass task, one Codex session per setup, plus one Claude Sonnet 5 and one Claude Opus 5 session on Configuration A only. All five sessions reached the correct driver call. | An observed difference on one task. There is no estimate of run-to-run variation. The Claude sessions used Configuration A only (no static graph, no Codebase Index), so they are comparable to the Codex standard-search baseline but not to Codex configurations B or C. Claude's token telemetry is not split into input/cached/output the way Codex's is — see [Claude Configuration A runs](#claude-configuration-a-runs). |

The five-task, 45-run pilot is pending. It can compare Codex configurations across those tasks. A full Claude comparison (configurations B and C, repeated runs, all five tasks) still requires its own runs with the same prompts, permissions, and scoring rules. One Configuration A observation per Claude model now exists for T04 only.

## Agent speed and token savings

**Every agent-level run executed so far, on one task (T04), side by side:**

| # | Agent / model | Configuration | Elapsed | Reported usage | Tool calls | Answer |
| --- | --- | --- | ---: | ---: | ---: | --- |
| 1 | Codex (`gpt-6.2-astra`) | A · Standard search | 73 s | 115,147 input tokens (94,033 cached) | unknown | Correct |
| 2 | Codex (`gpt-6.2-astra`) | B · Static package graph | 47 s | 91,693 input tokens (75,061 cached) | unknown | Correct |
| 3 | Codex (`gpt-6.2-astra`) | C · Codebase Index configured | 53 s | 94,368 input tokens (78,011 cached), 0 MCP calls recorded | unknown | Correct |
| 4 | Claude Sonnet 5 | A · Standard search | 68.2 s | 49,230 tokens, combined total | 19 | Correct |
| 5 | Claude Opus 5 | A · Standard search | 147.2 s | 58,550 tokens, combined total | 34 | Correct |

**Read this table carefully before concluding anything is "best":**

- **Only rows 1, 4, and 5 share a configuration** (A · standard search, no tool). Rows 2 and 3 have tool assistance Claude has never been given, so they aren't a fair comparison to either Claude row.
- **"Reported usage" is not one unit.** Codex's number is input tokens only, split out from cache; Claude's number is one combined total the harness reports, with no input/output/cache split. Row 4 looking smaller than row 1 does **not** mean Claude used fewer input tokens — the two numbers measure different things. Don't subtract across agents.
- **All five runs got the correct answer**, so this single task cannot distinguish accuracy between any of them — only speed, and only within the Configuration-A subset (rows 1, 4, 5), where Claude Sonnet 5 (68.2 s) was the fastest Configuration-A run, Codex standard search (73 s) next, and Claude Opus 5 (147.2 s) slowest — but each is **n = 1**, so this is a single observation per agent, not a reliable ranking.
- No agent has been run more than once per configuration, and no agent (Claude or Codex) has been run on T01–T03 or T05. **There isn't enough data yet to declare a best model or approach** — that needs the 45-run pilot in [TESTING.md](TESTING.md#pilot-schedule).

Full Codex run conditions, prompt, and methodology: [Public Compass feasibility runs](#public-compass-feasibility-runs). Full Claude run conditions and caveats: [Claude Configuration A runs](#claude-configuration-a-runs).

### Codex detail

The static graph session consulted the graph. The Codebase Index session made zero MCP calls, so its lower totals cannot be attributed to the tool. Timing excludes initial index preparation. Input totals include provider-cached tokens. Actual charges and repeatable savings remain unmeasured. [Run conditions and output tokens](#public-compass-feasibility-runs)

### How the values were calculated

**One row = one fresh Codex session answering T04.** There were three sessions total, one per configuration, with no repetitions. Each row shows the usage for that entire session. All differences use the single standard-search session as the baseline.

| Local run record | Input tokens | Of which cached | Output tokens | Elapsed before rounding |
| --- | ---: | ---: | ---: | ---: |
| `t04-a.jsonl` · Standard search | 115,147 | 94,033 | 1,996 | 72.740 s |
| `t04-b.jsonl` · Static graph | 91,693 | 75,061 | 1,710 | 46.950 s |
| `t04-c.jsonl` · Codebase Index configured | 94,368 | 78,011 | 2,072 | 53.048 s |

- **Tokens.** Each local JSONL record contains one `turn.completed` event. The table reads `usage.input_tokens` directly. Its cached portion is `usage.cached_input_tokens`. Output tokens are reported separately.
- **Time.** Approximate elapsed time is the log file’s last-write timestamp minus its creation timestamp. This includes agent reasoning and tool execution. Index setup happened beforehand, and other work overlapped on the machine.
- **Static graph.** Input reduction = (115,147 − 91,693) / 115,147 = **20.4%**. Time reduction = (72.740 − 46.950) / 72.740 = **35.5%** using the displayed millisecond values, or about **26 seconds**.
- **Codebase Index configured.** Input reduction = (115,147 − 94,368) / 115,147 = **18.0%**. Time reduction = (72.740 − 53.048) / 72.740 = **27.1%**, or about **20 seconds**. The trace recorded zero MCP calls.

The whole-second summary rounds each duration and displays approximate percentages. The prompt, graph-use evidence, and cache conditions are described in [Public Compass feasibility runs](#public-compass-feasibility-runs).

## Claude Configuration A runs

**One fresh session per model, Configuration A only, same T04 prompt and pinned commit as the Codex rows above.** On 17 December 2026, Claude Sonnet 5 and Claude Opus 5 each ran once against an isolated checkout of Compass commit `d59f2308f12ab05fb822b0f02a0a4a2eea6abb24`, restricted to local file reads, grep, and glob (no MCP servers, no static graph, no Codebase Index, no network access). Neither session modified any file.

| Model | Configuration | Elapsed | Tool calls | Total tokens (session total, harness-reported) | Answer |
| --- | --- | ---: | ---: | ---: | --- |
| Claude Sonnet 5 | A · Standard search | 68.2 s | 19 | 49,230 | Correct |
| Claude Opus 5 | A · Standard search | 147.2 s | 34 | 58,550 | Correct |

Both sessions independently reconstructed the same chain as the Codex rows: the toolbar button dispatches `createIndexOpened`, the modal's `createIndexFormSubmitted` thunk builds the spec and dispatches `createRegularIndex` (`packages/compass-indexes/src/modules/regular-indexes.ts`), which calls `DataServiceImpl.createIndex`, ending in the driver call `coll.createIndex(spec, options)` at `packages/data-service/src/data-service-impl.ts:1112` — matching the file and line identified by every prior Codex session. Both also correctly distinguished this from the separate listing path (`fetchIndexes` → `dataService.indexes` → `coll.indexes()`), which T04 explicitly requires. Opus additionally surfaced two further creation paths outside the required scope (the Atlas rolling-index build and the Atlas Search index flow) — extra, correct context rather than an error.

**Caveats, read before comparing to the Codex table above:**

- **Token figures are not comparable units.** The harness reports one combined per-session token total; it does not split input, cached-input, and output the way the Codex JSONL logs do. Do not compute a percentage saving between this column and Codex's "Input tokens" column — they measure different things.
- **Timing method differs.** Codex elapsed times come from local JSONL file timestamps; Claude's elapsed times come from the harness's own reported subagent duration. Both are wall-clock but were captured by different instrumentation.
- **n = 1 per model.** No repetitions were run. These are exploratory single-run observations, same status as the Codex T04 row — not pilot-grade evidence per [TESTING.md](TESTING.md#test-cases).
- **Configuration A only.** Neither Claude model was given the static graph or Codebase Index, so this cannot speak to whether those tools help Claude the way they helped Codex.
- **One retry.** The first Opus attempt stalled for over 600 seconds with no tool activity and was discarded as an environment/streaming issue, not scored as a wrong or failed answer. The reported row is the successful retry.
- **Compliance with "read-only" and "no network" was enforced by instruction, not by sandboxing** — unlike the sandbox-exec profile used for the offline checks elsewhere in this repo. Scores would benefit from re-running under an enforced read-only sandbox.

## Reliability by task

| Task | Strongest observed result | Limit |
| --- | --- | --- |
| Keep dependency answers current after edits | **CodeGraph MCP** recovered on all six fixture changes in about 2.25 s each. First candidate to trial for live Compass edits. | Immediately after an edit it could silently return old data. Refresh on real Compass is untested. |
| Find functions offline on Compass | **CodeGraph** returned exactly one expected file for each of three functions. CodeGraph MCP also found all three, with one extra candidate. | Three names at one commit. CodeGraph exposed an ignored definition in the separate fixture test. |
| Identify dependency edges | **Dependency Cruiser** matched the direct, transitive, and reverse sets on the relative-import fixture. | Unresolved workspace imports limited accuracy in other scenarios. |

All three agent sessions answered the same question correctly. Measuring reliability across engineering tasks still requires the controlled pilot. [Seven-tool results](docs/common-results.md) · [Pilot status](#what-is-missing)

## What did we measure on MongoDB Compass?

| Question | Compass result |
| --- | --- |
| Can tools index Compass and find functions offline? | **Yes for CodeGraph and CodeGraph MCP.** With the tools installed, the pinned checkout cached locally, and IP networking blocked, each built a fresh index and found all three expected files. CodeGraph MCP returned one additional candidate for `extractCollectionStats`. |
| Did the agent use fewer input tokens? | On T04, the static graph run used **23,454 fewer input tokens (20.4%)** than baseline. The Codebase Index configuration used **20,779 fewer (18.0%)**, but its trace recorded zero MCP calls. Each configuration ran once. |
| Did all agents find the correct answer? | Yes for T04, across all five observed sessions (three Codex configurations, plus Claude Sonnet 5 and Claude Opus 5 on Configuration A). All traced the create-index action to the MongoDB driver write at `data-service-impl.ts:1112`. |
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

**0 of 45 controlled runs scored.** The three Codex T04 sessions and the two Claude T04 sessions above were all exploratory. The pilot covers five tasks, three configurations, and three repetitions per task — per model.

1. Record the Compass Electron trace for T05 and freeze the five prompts and verified answers. The runtime install was blocked by npm registry DNS failure and a missing cached dependency.
2. Run the randomized pilot, verify graph use from each trace, and score answers against the hidden keys — for Codex and for each Claude model.
3. Compare accuracy, completion, tokens, elapsed time, and cost per correct answer, including indexing overhead. Repeatable savings and an adoption decision remain open.
4. Give Claude the static-graph and Codebase Index configurations (B and C) that Codex already has, and settle on one token-accounting method (ideally input/cached/output split, matching the Codex JSONL convention) so model comparisons use the same units.

[Pilot tasks and scoring](TESTING.md#test-cases) · [Acceptance criteria](HYPOTHESES.md) · [Current recommendation](PROPOSAL.md)
