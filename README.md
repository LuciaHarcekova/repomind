# RepoMind

![Status: Proposal](https://img.shields.io/badge/status-proposal-8250df)
![Target: npm](https://img.shields.io/badge/target-npm-cb3837)

RepoMind is a proposed open-source npm package that helps developers and AI agents trace dependencies, assess changes, and find relevant code offline.

[Benchmark](TESTING.md) · [Hypotheses](HYPOTHESES.md) · [Security](SECURITY.md) · [Results](RESULTS.md) · [Proposal](PROPOSAL.md) · [Roadmap](ROADMAP.md)

## Why build RepoMind?

A small change to a shared function can affect several applications. Developers trace callers and look for tests across packages. AI agents repeat those searches across sessions, spending time and tokens rereading unchanged code.

## Why use RepoMind instead of asking a model directly?

**The goal is to reuse repository knowledge across sessions.** An agent answering “Who calls this function?” may need to search the same files each time. RepoMind would update a local dependency graph as files change and return caller paths with source references.

Developers could check those paths offline. For questions like “Could this change break checkout?”, a model could use the relevant code to reason about behavior.

## Questions RepoMind should answer

- Which applications depend on the function I just changed?
- How does a change reach each application through shared packages?
- Which tests exercise the affected code?
- Which definitions, callers, and tests fit within my agent’s token budget?
- Has any of that code changed since the last query?

## First milestone

Build a prototype that answers **“What could my Git diff affect?”**

1. Index files, symbols, imports, and references in SQLite.
2. Update the graph when files change and invalidate stale results.
3. Trace changed symbols to dependent packages, applications, and tests.
4. Show the dependency path behind each result in the CLI.

- **Offline queries** should work without an AI account or API key.
- **Agent integration** would come later through a Model Context Protocol (MCP) server that returns relevant source snippets within a token budget.

## Existing Solutions

Based on project documentation. These tools have yet to be tested on Compass.

| Project | What it can do | What it can’t do |
| --- | --- | --- |
| [Codebase Index](https://github.com/denfry/codebase-index) | Trace change impact to files and lines | Analyze multiple repositories as one workspace |
| [Codebase Memory MCP](https://github.com/DeusData/codebase-memory-mcp) | Select tests for a change and watch indexed projects | Start watching files through CLI indexing alone |
| [TokenSave](https://github.com/tokensave-dev/tokensave-cli) | Serve code graphs over MCP and preview renames | Guarantee that every rename matches the intended symbol binding |
| [CodeGraph](https://github.com/codegraph-ai/CodeGraph) | Trace call chains and retain context across sessions | Run the security analysis tools in the community edition |
| [CodeGraph MCP](https://github.com/StarQuant/codegraph-mcp) | Keep a local graph in sync with edits | Reduce file reads for agents that never query the graph |
| [CodeScale MCP](https://github.com/syphon1c/code-scale-mcp) | Retrieve individual symbols from TypeScript and 12 other languages | Extract symbols from Scala files |
| [Dependency Cruiser](https://github.com/sverweij/dependency-cruiser) | Validate JavaScript and TypeScript dependencies | Detect [JSDoc imports](https://github.com/sverweij/dependency-cruiser/blob/main/doc/faq.md) without the TypeScript parser and explicit configuration |

Start with Codebase Index, Codebase Memory MCP, and TokenSave on the same Compass diffs. Can they trace a shared change to specific applications and tests after a branch switch or an uncommitted edit? Use the results to decide which components to reuse.

## Potential impact

| Goal | What to measure |
| --- | --- |
| Find affected code faster | Time to identify the correct callers and tests |
| Catch missed dependencies | Known impacts found, missed, or incorrectly flagged |
| Reduce AI context costs | Input tokens and usage charges per successfully completed task |
| Keep results current | Update time and discrepancies against a fresh index |

Compare the same tasks with and without RepoMind, including indexing time and storage. Compass is a candidate for the first case study. Savings remain unverified.

## Open questions

- How should RepoMind flag calls it cannot resolve statically?
- How much context can an agent omit before task accuracy drops?
- When does maintaining a local index save more time than it costs?
