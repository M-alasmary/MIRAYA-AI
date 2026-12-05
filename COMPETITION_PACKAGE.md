# Telethon · MIRAYA AI | مرايا

## Executive summary

MIRAYA helps telecom teams investigate underserved customer groups, compare product designs and decide what to test with customers. Pilgrim Connect explores how shared data, multilingual activation and accessible support could serve international pilgrim groups. MIRAYA Core builds reproducible synthetic societies, evaluates offers, stress-tests assumptions and searches for feasible trade-offs. The evidence gate holds the decision for customer validation.

Thirty paired synthetic runs found a mean evolutionary hypervolume advantage of 0.1713 over matched-budget random search (95% paired interval 0.1202 to 0.2224). The original recorded experiment selected variant E257 under its configured weights. Show it as an option for a field pilot. A local engine run of 10,000 twins took 4.32 seconds, excluding HTTP.

## Three-minute pitch

1. **0:00–0:45** Describe the connectivity challenge for a multilingual pilgrim group. Explain why studying individual data demand alone misses group onboarding and shared-allowance issues.
2. **0:45–1:45** Show how the seeded customer society generates needs and competing offers. Walk through simulation, critique and evolution. Point to measured trade-offs and the matched-budget search comparison.
3. **1:45–3:00** Review the recommended variant and its risks. Explain the field pilot and evidence hold. Close with the decision a telecom operator can make today: approve a customer research experiment.

## Five-minute demonstration

Open Decision Lab and select the pilgrims preset with seed 2026. Run the 100-twin experiment for a fast live session. Show needs, initial product pricing and allowance, stress tests and the Pareto alternatives. Open the evidence decision and explain the proposed research metrics. For persistence, open Persistent experiments on the experiment service, submit the same configuration, and restore the report by its ID. If the live service is unavailable, open demo/index.html and identify it as a recorded run.

## Judge questions

- **Where do the numbers come from?** MIRAYA Core computes them from versioned assumptions and seeded synthetic populations. The replication dataset and scripts contain the underlying results.
- **Can this forecast adoption?** The current results describe simulated offer choices. A consented field pilot is required to estimate real adoption and willingness to pay.
- **What does the language model contribute?** The pilot was separately evaluated for tool selection and arguments. MIM-1 training and activation gates remain open. The live deterministic experiment runs independently.
- **What persists?** The local API stores experiment configurations, status and reports in SQLite. Named operator credentials scope records by owner. Hosted deployment remains to be verified.
