# Evaluating dependency queries

**Question** · Which workspace packages directly import the target?

The current runner checks exact matches, missing packages, and extras. Phase 5 adds independent reference answers, accuracy metrics, and reliability checks.

## Reference answers

Run `npm run ground-truth` for the [controlled fixture](../fixtures/README.md) or `npm run ground-truth -- <workspace-root>` for another npm workspace. The generator reads files selected by the root tsconfig.json. It resolves static imports through TypeScript and uses single-file workspace exports when packages are unlinked.

The JSON output lists direct dependencies, reverse importers, and unresolved paths. A nonzero exit signals an error or unresolved imports. Review these before scoring. The runner generates answers before indexing each fixture. Unresolved imports stop scoring for that run. Each JSON result contains separate accuracy and diagnostic means with sample counts.

- Count a static import even if the importer never calls the symbol.
- Exclude transitive consumers, comments, and imports within the same package.
- Test re-exports, dynamic imports, and type-only imports separately.
- Compare full, case-sensitive package names as sets. Ignore order and duplicates.
- Flag unresolved reference imports for review. Exclude ambiguous cases from scoring.

## Evidence and outcomes

Record the evidence for each completed query. Only complete `imports` results contribute to direct-import accuracy. Score `calls`, `impact`, `manifest`, and incomplete import results separately as diagnostics. Unsupported queries have no score.

Score each tool, query mode, fixture variant, and target separately. An exact set from a call graph can still miss imports in other scenarios.

| Outcome | Rule |
| --- | --- |
| Passed | All three direct import queries return exactly the expected set. |
| Failed | A completed direct query misses a package or adds an unexpected one. |
| Partial | The tool provides indirect evidence, such as calls or impact, or reports incomplete coverage. |
| Unsupported | The requested operation is unavailable. |
| Error | Execution fails, times out, or returns unusable data. |
| Untested | No attempt was made. |

Keep individual outcomes. For mixed runs, report errors first, then unsupported operations, partial evidence, and failed matches. Flag missing repetitions as incomplete.

## Accuracy

The [evaluator](../src/evaluator.ts) counts correct packages (TP), unexpected packages (FP), and missing packages (FN) per completed answer. Run `node --test tests/evaluator.test.ts` to verify the examples.

| Metric | Calculation |
| --- | --- |
| Precision | TP / (TP + FP) |
| Recall | TP / (TP + FN) |
| F1 | 2TP / (2TP + FP + FN) |
| Exact match | FP = 0 and FN = 0 |

Store undefined ratios as `null` and display them as **—**. An empty answer is valid when the tool completed the query successfully.

| Expected | Returned | Precision | Recall | F1 | Exact |
| --- | --- | ---: | ---: | ---: | --- |
| components, database | components | 100% | 50% | 66.7% | No |
| components | components, web | 50% | 100% | 66.7% | No |
| components | Empty | — | 0% | 0% | No |
| Empty | web | 0% | — | 0% | No |
| Empty | Empty | — | — | — | Yes |

Average defined scores across repetitions, then weight each scenario equally. Report sample counts. Keep partial evidence separate from direct accuracy. Exclude errors and unsupported operations from accuracy averages and show their counts.

## Reading the report

Run `npm run benchmark:report` to refresh the latest Markdown report. Parentheses show how many scenarios contributed to each mean. Check recall alongside precision. Empty answers have undefined precision, even when they miss every importer. The coverage table counts attempts by evidence type and execution outcome.

## Reliability

Each JSON result includes `reliability` for one target, variant, and query mode. Rates use fractions from 0 to 1. Missing and unsupported attempts are counted separately.

- **Errors and timeouts** · Divide each count by attempted supported queries. Timeouts are excluded from the other error count.

- **Execution success** · Completed queries divided by attempted supported queries, including errors and timeouts in the denominator.
- **Consistency** · Frequency of the most common normalized answer divided by completed answers. Require at least two answers. A consistently wrong answer still scores 100% here.
- **Latency** · Report minimum, median, maximum, and range in milliseconds only when every planned query completed with a valid timing. List failures and timeouts separately.
