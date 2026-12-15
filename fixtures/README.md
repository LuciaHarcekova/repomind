# Benchmark fixtures

A fixture is a small example repository with known dependencies. We compare each tool’s answers with those dependencies to check its accuracy.

In the [TypeScript monorepo](typescript-monorepo/), `desktop` and `web` are sample apps. They let us test whether a change affects one app or both. Other repositories can use any names and layout.

## Correctness scenarios

Each [scenario](../benchmarks/correctness/scenarios.ts) runs in a disposable copy. The [reference tests](../tests/scenarios.test.ts) verify these expected direct importers.

| ID | Change | Target | Expected importers |
| --- | --- | --- | --- |
| E01 | Original fixture | database | desktop |
| E02 | Database reads normalize.name without calling it | shared | components, database |
| E03 | E02 with a relative import | shared | components, database |
| E04 | Original fixture without workspace links | shared | components, database |
| E05 | E04 with offline npm workspace links | shared | components, database |
| E11 | Desktop stops importing database | database | None |
| E12 | E11 with a commented database import | database | None |

Run `node --test tests/scenarios.test.ts` for reference checks or `npm run check:links` after [tool setup](../docs/tool-integrations.md) for the live E04/E05 comparison.
