# Compass engineering recommendation

**Keep the current workflow while evaluating existing tools.** Shortlist CodeGraph for structural symbol retrieval and CodeGraph MCP for change tracking. Both found the three sampled Compass definitions. CodeGraph returned complete fixture source but exposed an ignored definition. CodeGraph MCP caught the live fixture edits but briefly returned stale results.

Use Dependency Cruiser as a reference for dependency edges. Retain Codebase Index in the agent pilot to test context savings. Its tool-enabled feasibility session made zero MCP calls. No measured result yet justifies building a new engine or adopting any candidate across teams. [Fixture comparison](docs/common-results.md) · [Compass results](RESULTS.md)

| Decision | Evidence needed |
| --- | --- |
| Adopt an existing tool | It meets critical criteria and delivers repeatable savings at expected usage. |
| Extend an existing tool | A reproducible gap can be addressed through its existing interfaces. |
| Prototype RepoMind | A high-impact gap persists across candidates and a small prototype could demonstrate an improvement. |
| Keep the baseline | Benefits do not cover maintenance costs or critical risks remain unresolved. |

## Decision still open

A team adoption decision needs repeated, scored tasks, verified tool use, and measured indexing overhead. Resolve ignored-file handling and stale answers before broader use. The full pilot requires a recorded runtime trace for T05.
