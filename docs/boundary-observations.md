# Observed paths for B20–B25

One run per tool on the linked TypeScript workspace fixture. Each row is one executed query. An empty set means the query returned no files. The B20 symbol controls can run even when the adapter lacks the dependency query needed for the full B20 test.

| Tool | Probe | Fixture input | Returned paths | Matched expected set? |
| --- | --- | --- | --- | --- |
| codebase-index | B20 | neighbor control | `apps/desktop/public.ts` | Yes |
| codebase-index | B20 | local control | `apps/desktop/public.ts` | Yes |
| codebase-index | B20 | foreign definition | Empty set | Yes |
| codebase-index | B20 | cross.ts | Empty set | No |
| codebase-index | B21 | left.ts | `apps/desktop/right.ts` | Yes |
| codebase-index | B21 | right.ts | `apps/desktop/left.ts` | Yes |
| codebase-index | B22 | alias.ts | `apps/desktop/public.ts` | Yes |
| codebase-index | B23 | dynamic.ts | `apps/desktop/public.ts` | Yes |
| codebase-index | B24 | index.ts | `packages/components/index.ts`, `packages/database/index.ts` | Yes |
| codebase-index | B25 | ignored definition | Empty set | Yes |
| codebase-memory | B20 | neighbor control | `apps/desktop/public.ts` | Yes |
| codebase-memory | B20 | local control | `apps/desktop/public.ts` | Yes |
| codebase-memory | B20 | foreign definition | Empty set | Yes |
| codebase-memory | B20 | cross.ts | Empty set | No |
| codebase-memory | B21 | left.ts | `apps/desktop/right.ts` | Yes |
| codebase-memory | B21 | right.ts | `apps/desktop/left.ts` | Yes |
| codebase-memory | B22 | alias.ts | `apps/desktop/public.ts` | Yes |
| codebase-memory | B23 | dynamic.ts | Empty set | No |
| codebase-memory | B24 | index.ts | Empty set | No |
| codebase-memory | B25 | ignored definition | Empty set | Yes |
| tokensave | B20 | neighbor control | `apps/desktop/public.ts` | Yes |
| tokensave | B20 | local control | `apps/desktop/public.ts` | Yes |
| tokensave | B20 | foreign definition | Empty set | Yes |
| tokensave | B25 | ignored definition | Empty set | Yes |
| dependency-cruiser | B21 | left.ts | `apps/desktop/right.ts` | Yes |
| dependency-cruiser | B21 | right.ts | `apps/desktop/left.ts` | Yes |
| dependency-cruiser | B22 | alias.ts | `apps/desktop/public.ts` | Yes |
| dependency-cruiser | B23 | dynamic.ts | `apps/desktop/public.ts` | Yes |
| dependency-cruiser | B24 | index.ts | `packages/components/index.ts`, `packages/database/index.ts` | Yes |
| codegraph-mcp | B20 | neighbor control | `apps/desktop/public.ts` | Yes |
| codegraph-mcp | B20 | local control | `apps/desktop/public.ts` | Yes |
| codegraph-mcp | B20 | foreign definition | Empty set | Yes |
| codegraph-mcp | B25 | ignored definition | Empty set | Yes |
| codescale | B20 | neighbor control | `apps/desktop/public.ts` | Yes |
| codescale | B20 | local control | `apps/desktop/public.ts` | Yes |
| codescale | B20 | foreign definition | Empty set | Yes |
| codescale | B25 | ignored definition | `apps/desktop/ignored.ts` | No |
| codegraph | B20 | neighbor control | `apps/desktop/public.ts` | Yes |
| codegraph | B20 | local control | `apps/desktop/public.ts` | Yes |
| codegraph | B20 | foreign definition | Empty set | Yes |
| codegraph | B25 | ignored definition | `apps/desktop/ignored.ts` | No |

[Fixture definitions and expected paths](../src/boundaries.ts) · [Capability matrix](common-results.md)
