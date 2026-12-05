# Pilgrim Connect research results

Does evolutionary search cover the adoption–contribution trade-off better than uniform random search under equal evaluation budgets? The replicated comparison used 100 synthetic pilgrims and seeds 2026 through 2055. Both methods used the same genome, simulation and feasibility constraints. Each run normalized the two axes using both fronts, then measured dominated hypervolume. The analysis pairs both methods by seed.

| Statistic | Paired hypervolume difference |
|---|---:|
| Mean | 0.1713 |
| Median | 0.1422 |
| Standard deviation | 0.1369 |
| 95% paired t interval | 0.1202 to 0.2224 |
| Mean divided by paired standard deviation | 1.2518 |

Run the comparison from the repository root with node scripts/benchmark-pilgrim.mjs. The per-seed data are in docs/pilgrim-optimization-replications.json.

Seed 2026 reproduced the original scores of 0.8643 and 0.8447, 208 evaluations per method, and core hash 2a40436e. The original +0.0196 was one of the thirty differences. The higher mean reflects results across the other seeds under the same tested setup. These data do not isolate the effects of population sampling and optimizer initialization. The interval describes paired synthetic experiments under this setup. Customer adoption, price sensitivity and commercial feasibility require field evidence.

## Customer validation

Recruit consenting pilgrim groups across languages, device compatibility and digital literacy. Compare the existing onboarding flow with a multilingual assisted prototype. Record activation completion, time, comprehension, support requests and accessibility failures. Ask participants whether they understood the shared allowance and total group price, and when they needed help. Collect only group-level research data needed for analysis. Agree on decision thresholds and sample size before recruitment. Keep the product on hold until the operator reviews the field results.
