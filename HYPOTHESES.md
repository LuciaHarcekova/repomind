# Research hypotheses

Compare each candidate with A on the same tasks. Record each hypothesis as supported, rejected, or inconclusive per candidate.

| ID | Hypothesis | Evidence |
| --- | --- | --- |
| H1 | Median input tokens fall by at least 25%. | Agent usage logs |
| H2 | Median task time falls by at least 20%. | Wall time from submission to completion or termination |
| H3 | Strict accuracy matches or exceeds baseline. | Blind scores across all attempts |
| H4 | Incremental updates match clean rebuilds. | Graph or query comparisons after each edit |
| H5 | Independent sessions reuse repository knowledge. | A new question uses the existing index without a rebuild |
| H6 | Core dependency and impact queries work offline. | Network-disabled checks |
| H7 | Usage savings exceed setup and maintenance costs. | Break-even point within the planned workload |

## Pilot acceptance criteria

| Priority | Measure | Target |
| --- | --- | --- |
| Critical | Strict accuracy and completion rate | Each ≥ baseline |
| Critical | Stale answers presented as current | 0 |
| Critical | Security or privacy violations | 0 |
| High | Median input tokens | ≥25% reduction |
| High | Median execution time | ≥20% reduction |
| High | Cost per correct task | ≥20% reduction |
| Medium | Time from saving one changed import to a correct query | ≤5 seconds per edit |
| Medium | Required offline checks | 100% pass |

A critical failure blocks adoption. Resolve unknown critical results before advancing. Prioritize candidates meeting all high targets for a larger trial. Document missed targets and repeat with more runs and coding tasks before drawing conclusions about code quality or adoption.
