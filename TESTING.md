# MongoDB Compass benchmark

**Can persistent codebase intelligence reduce token use, execution time, and cost without reducing accuracy or code quality?**

**Pilot** · T01–T05 × A–C × 3 repetitions = **45 runs per model**. Use fresh sessions and prebuilt indexes where available. Run all other tasks and reliability checks separately.

Review the [targets](HYPOTHESES.md) and [data handling rules](SECURITY.md) before running. Report aggregate findings in [RESULTS.md](RESULTS.md).

## Fixture test questions

These probes query tools directly on a synthetic repository. The [results matrix](docs/common-results.md) shows the outcome for each tool and probe.

| Probe | Question |
| --- | --- |
| B01–B04 | How long until the index is ready? How much disk space, peak memory, and CPU time does indexing use? |
| B05–B08 | Can the tool locate a named function? Can it identify direct dependencies, transitive dependencies, and reverse dependencies? |
| B09–B10 | Given a Git diff, which files and applications are affected? |
| B11–B13 | Does retrieval return the complete function source? How quickly does a repeated lookup return, and can it find a related function? |
| B14–B17 | How soon do results reflect a removed or restored import, a deleted or moved file, a branch switch, or an uncommitted edit? |
| B18–B19 | Does the index survive a restart? With networking disabled, are the initial and refreshed answers correct? |
| B20 | Can the tool distinguish two repositories’ symbols and follow a dependency across their boundary? |
| B21–B24 | Can it detect both edges of a cycle and resolve TypeScript aliases, dynamic imports, and linked workspace packages? |
| B25 | Can symbol search reveal a definition in a Git-ignored file? |

## Pilot schedule

Run `node src/runner.ts 42` with Node 24 to print the 45 planned runs as JSON. Record the seed and use the same schedule for reproduction. Each block contains one task and repetition with A–C in shuffled order.

The planner reads the JSON descriptions below. It does not configure agents, enforce permissions, or launch sessions. Apply and verify each setup manually.

## Configurations

| ID | Agent access |
| --- | --- |
| [A](configurations/baseline.json) | Standard repository search and file reads. Disable extra indexes and graph tools. |
| [B](configurations/static-graph.json) | A plus a read-only dependency graph generated at the pinned commit. Record the generator and version. |
| [C](configurations/codebase-index.json) | A plus [Codebase Index](https://github.com/denfry/codebase-index) with incremental indexing and MCP. |
| D | A plus [Codebase Memory MCP](https://github.com/DeusData/codebase-memory-mcp) with a persistent index. |
| E | A plus RepoMind once a prototype is available. Record enabled features. |

Run A–C first. Add one row per additional tool and repeat the same baseline whenever the model or repository changes.

## Test cases

Open the linked prompts for T01–T05. Replace angle-bracket fields once per batch. For T05 specify the server version, dataset, permissions, and feature flags. Freeze all five prompts and fixtures before the first run. Keep the answer key and scoring checks outside the agent’s workspace.

| ID | Engineering question or task | How to verify |
| --- | --- | --- |
| [T01](tasks/T01-shared-packages.md) | Which internal packages do Compass Electron and Data Explorer Web share through manifest dependencies? | Compare the package list and dependency paths with both applications’ manifests. |
| [T02](tasks/T02-component-consumers.md) | Which files use the selected React component, including through re-exports? | Include literal dynamic imports. Exclude re-export-only files and indirect wrapper consumers. Flag computed paths separately. |
| [T03](tasks/T03-impact-analysis.md) | Which applications would this specific Git diff affect? | Verify each dependency path and check for missed or unaffected apps. |
| [T04](tasks/T04-index-creation.md) | When a user creates an index in Compass Electron, which UI action, handler, and driver call perform the write? | Verify the UI entry point, handler, and database call. |
| [T05](tasks/T05-execution-flow.md) | Which calls run when a user opens the Indexes tab from Documents, through the first listing of collection indexes? | Pin server version, fixture, permissions, flags, and a fresh app launch. Compare calls through the first index listing with a recorded trace. |
| T06 | Review a patch containing known defects. | Count seeded defects found, missed, and false alarms. |
| T07 | Select tests for a fixed change. | Count omitted tests known to catch the regression and extra tests outside the reviewed relevant set separately. |
| T08 | Implement a small UI enhancement. | Check acceptance criteria, UI tests, and unintended changes. |
| T09 | Fix a reproducible bug. | Confirm the regression test fails before the fix and passes afterward. |
| T10 | Refactor a shared component. | Run consumer tests and type checks. Review public API compatibility. |
| T11 | Trace runtime imports from both application entry points. | Check reachable packages against a recorded run. List peer declarations separately from observed loads. |

## Run procedure

1. Confirm which tools and logs are approved for Compass. Keep source code, prompts, and raw traces in approved storage. Isolate answer keys and prior results from every agent.
2. Pin the Compass commit, agent and model versions, reasoning settings, permissions, time limit, hardware, and tool versions. Save each prompt and expected answer separately.
3. Prepare isolated workspaces with identical source files. For the pilot, build B and C once, record setup overhead, and reuse their indexes. Verify A cannot access either index.
4. For each task and repetition, shuffle A–C and record the order. Start a fresh agent session each time. Keep provider cache settings fixed and log cache hits. Verify graph use from tool traces.
5. Score answers without seeing the configuration. Mark a run complete if it returns the requested deliverable within the time limit. Mark it correct only if it meets every required check with no unsupported claims.
6. For T08–T10, start each run from a clean disposable copy. Require passing checks and review the diff for regressions and unrelated edits.

## Accuracy scoring

Strict accuracy is correct runs divided by attempts. Timeouts and incomplete runs fail. For list tasks, deduplicate by the agreed identifier and compare with the answer key. Count matches (TP), extras (FP), and omissions (FN).

| Metric | Formula | Example with 9 matches, 2 extras, 1 omission |
| --- | --- | --- |
| Precision | TP / (TP + FP) | 81.8% |
| Recall | TP / (TP + FN) | 90.0% |
| F1 | 2TP / (2TP + FP + FN) | 85.7% |

Mark zero denominators undefined. Score evidence and dependency paths separately for strict correctness. The example fails the strict check.

## Run log

Copy this table for each attempt. Use **unknown** for unavailable telemetry and **N/A** for metrics that do not apply.

| Field | Observation |
| --- | --- |
| Date, run ID, task, configuration, repetition, order | — |
| Commit, fixture, prompt version, environment record | — |
| Agent, model, tool versions, cache condition | — |
| Input, provider-cached input, output tokens | — |
| Elapsed seconds, timeout, failure reason, tool calls, unique files read | — |
| Graph queried, MCP response bytes, provider cache settings | — |
| Peak memory (MB), average CPU (%) during indexing and querying | — |
| TP, FP, FN, precision, recall, F1 | — |
| Usage cost, currency, billing source | — |
| Initial build seconds, update seconds, index size in MB | — |
| Completed, correct, missing or incorrect claims | — |
| Tests passed / run, review findings, errors | — |
| Evidence or approved log reference | — |

## Compare results

- Compare matching tasks and repetitions against A. Use all attempts for accuracy, completion, and medians. Report the interquartile range, failures, and timeouts alongside medians. Check timing again on pairs where both answers were correct.
- Calculate reduction as `100 × (baseline − candidate) / baseline`. Leave it undefined for a zero baseline. Report per-task results so regressions stay visible.
- Divide total usage and indexing costs by correct runs. Include updates and count shared setup once per batch. With no correct runs, mark cost per correct task undefined. Report build and update time separately and include both in total elapsed time.
- Track provider cache hits separately from index reuse. Avoid double-counting cached tokens included in input totals. Label estimated costs and keep subscription fees separate.
- Treat the pilot as exploratory. Investigate any loss of accuracy, failed checks, or stale results before recommending adoption.

### Indexing break-even

Set an expected query volume and edit frequency before testing. Use means for cumulative projections and the same units throughout.

- Net saving per query = baseline query time − indexed query time − average maintenance time per query.
- Queries to recover setup = round up(initial indexing time / net saving per query). There is no break-even for positive setup cost if net savings are zero or negative.
- **Illustration** · 120 seconds of setup and 60 − 25 − 5 = 30 seconds saved per query recover setup in **4 queries**.

Repeat with measured costs or tokens. Record projected and actual totals separately.

## Cache scenarios

| Condition | Procedure | Record |
| --- | --- | --- |
| Cold | Start without an index, build it, then ask the first question. | Build time, storage, first-query time and cost |
| Warm | Keep the index. In separate new sessions, repeat the question and ask a different one about the same package. | Accuracy, latency, tokens, provider cache hits |
| Incremental | Edit a dependency and ask a question whose answer should change. | Time to a correct answer and any stale results |

### Context reuse checks

Prime the index with one question. Start each check from the same saved state in a new session unless specified. Record index reads, rebuilds, retrieved files, provider cache hits, and correctness. A faster answer alone cannot establish index reuse.

| ID | Scenario | What to check |
| --- | --- | --- |
| C01 | Repeat in the original session | Conversation reuse |
| C02 | Repeat in a new session | Persistence across sessions |
| C03 | Ask a new question about the same package | Retrieval beyond the previous answer |
| C04 | Ask about a related package | Correct dependency traversal |
| C05 | Use another agent with the same index | Reuse without rebuilding. Report separately from model comparisons. |
| C06 | Repeat after changing an import | Old relationship disappears |
| C07 | Ask about an unrelated package | Irrelevant context stays out |
| C08 | Restart the machine and query again | Saved index survives restart |

## Freshness and recovery

For B, record stale results before a manual rebuild and time the rebuild separately. Only automatic updates count toward incremental latency.

Apply one change at a time in a disposable workspace. Query immediately and again after the update. Compare sorted symbols and edges with a clean rebuild from the same files, ignoring timestamps and generated IDs. If graph export is unavailable, compare identical queries. Check both against the expected change.

| Scenario | Expected result | Observed result / tool |
| --- | --- | --- |
| Edit a file or leave an import uncommitted | Local changes appear before commit. | — |
| Add, delete, or rename a component or package | New paths resolve and obsolete references disappear. | — |
| Switch branches | Only the active branch’s relationships remain. | — |
| Edit package.json or tsconfig paths | Dependencies and aliases resolve to the new targets. | — |
| Introduce a cycle | The cycle is visible and traversal terminates. | — |
| Stop the watcher, then edit a file | The tool refreshes or warns before returning stale data. | — |
| Restart the machine | The saved index loads and catches up on missed edits. | — |
| Supply a damaged copy of the index | The tool reports the error or rebuilds safely. | — |

## Offline checks

Install dependencies and optional local models first. Disable network access and repeat each check per tool. Record **pass**, **fail**, **unsupported**, or **untested**. The first four rows are required. Unsupported required checks fail the target. Exclude cloud model calls.

| Check | Tool and result | Evidence |
| --- | --- | --- |
| Build a local index | — | — |
| Query dependencies and reverse dependencies | — | — |
| Analyze a local Git diff | — | — |
| Update after an edit and reopen the saved index | — | — |
| Run optional local semantic search or model queries | — | — |
