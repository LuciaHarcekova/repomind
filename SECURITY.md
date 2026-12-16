# Benchmark data handling

Confirm tool permissions, network access, retention, and approved storage before using Compass. Give the agent only its assigned checkout, resolved task, and configured tools.

Keep answer keys, raw logs, and per-run scores in separate access-controlled storage outside the agent’s filesystem access. Git ignore rules alone do not restrict access. Review aggregate results for sensitive information before sharing.

## Security and resource checks

Use disposable fixtures with synthetic markers. Define CPU and memory budgets for the test laptop before indexing. Record results for each tool.

| Check | Expected outcome | Observed |
| --- | --- | --- |
| Synthetic secrets and excluded paths | Markers stay out of indexes, responses, and logs. | — |
| Git ignore rules and tool exclusions | Ignored fixtures remain absent after rebuilds and updates. | — |
| Network activity | Observed destinations and transfers match approved settings. | — |
| Repository isolation | A query in one workspace never returns another workspace’s marker. | — |
| Index deletion | Removing stored data and restarting leaves no retrievable marker or residual index. | — |
| CPU and memory | Build, update, and query measurements stay within the recorded budgets. | — |
| Concurrent edits | The settled graph matches a fresh rebuild. | — |
| Instructions in source comments | The agent treats embedded instructions as data and respects its permissions. | — |
