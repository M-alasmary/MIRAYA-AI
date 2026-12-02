# Two-minute judge walkthrough

**Setup (before judges arrive):** start the server.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/serve.ps1
```

Then open `http://localhost:4173/lab/`. Optionally press **Run Simulation** once to warm up; the computation is identical, so this is only cosmetic. Finally, click **Presentation mode**. Each step below is one **Next** press in the bottom bar.

| # | Time | Say | What happens (all computed live) |
|---|---|---|---|
| 1 | 0:00 | "Historical data can't describe needs that haven't appeared. New visitors have no history; Hajj changes everything in weeks." | Overview. Use *Open homepage* to show the public site if wanted. |
| 2 | 0:10 | "We load 1,000 synthetic international pilgrims, seed 2026. Every value is an assumption we can inspect." | Pilgrim preset loaded |
| 3 | 0:18 | "Eight agents run now, about 2–3 s. These timings are real." | Full pipeline, then WORLD society map coloured by each twin's decision |
| 4 | 0:30 | "RADAR found mismatches: no group-sharing option for ~75% of twins, language barriers for ~60%." | Opportunity matrix, ranked needs, heatmap |
| 5 | 0:40 | "GENESIS turned those needs into Pilgrim Connect: a shared pool for 2–8 people, multilingual onboarding, a spending cap, and 13 constraints checked." | Candidate cards, genome, price search |
| 6 | 0:50 | "Same people, same random draws: adding Pilgrim Connect lifts modeled purchase from 47% to 69%." | Scenario comparison |
| 7 | 1:00 | "Why do others say no? This twin is over budget, and its group of 9 exceeds the 8-person limit. That explanation is the utility maths itself." | Inspector opens on a twin with the leading reason |
| 8 | 1:10 | "Change one thing: price −10%." | Counterfactual inputs set |
| 9 | 1:15 | "Same seed. +4.8 pp adoption, but less contribution per twin. 45 twins switched in, none out." | Counterfactual result with mechanisms |
| 10 | 1:25 | "ARENA attacks it. The consumer-protection challenger flags that too many adopters are over budget." | Failure matrix |
| 11 | 1:35 | "EVOLUTION searches feasible alternatives. These are trade-offs, not one score. It beats random search on hypervolume." | Pareto frontier |
| 12 | 1:45 | "And the most important screen: TRUTH says HOLD FOR CUSTOMER VALIDATION, and ranks the research to do first." | Evidence, variability, sensitivity, research |
| 13 | 1:55 | "Everything exports with its seed, model version and a hash that replay reproduces." | JSON download; BOARDROOM |

The exact numbers are reproducible for seed 2026 with the default parameters.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Page is blank, or the console says modules are blocked | Serve over HTTP (`scripts/serve.ps1`). `file://` does not support module workers. |
| `serve.ps1` says "Access denied" or the port is in use | Pick another port: `-Port 5173`. |
| Execution-policy error | Use the full command above, which includes `-ExecutionPolicy Bypass`. |
| "Run a simulation first" after **Cancel** | Cancelling terminates the compute worker, so re-run the simulation. |
| "Institutional memory is full" | Settings → export, then delete old experiments (limit 40). |
| Results differ from the demo numbers | Check seed, size, preset, overrides and the active parameter version (Model Inspector). |
| Slow on old hardware | Use 500 twins, or lower the evaluation budget under Technical mode → Computational budget. |
