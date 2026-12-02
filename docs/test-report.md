# Test execution report

**Date:** 2026-12-02
**Environment:** Windows 11 Pro (10.0.26200), 16 logical cores, 31.8 GB RAM. Browser: the Chromium-based Claude desktop browser (Chrome/156). Server: `scripts/serve.ps1`.
**Not available:** Node.js, Python, git, Playwright, Vitest, Pytest. Nothing was installed, so no external test framework was used.

All results below were **actually executed**. No result is estimated.

## Summary

| Suite | Location | Tests | Passed | Failed |
|---|---|---|---|---|
| Core (RNG, statistics, population, presets, constraints, cost model, Pareto, memory, registry, knowledge graph, assistant, exports) | `tests/unit/core.test.js` | 25 | 25 | 0 |
| Behavioural mechanisms | `tests/unit/behavior.test.js` | 13 | 13 | 0 |
| Integration (agent hand-offs, persistence, replay, counterfactual, evidence hold, partial runs, invalid input, resident society) | `tests/integration/pipeline.test.js` | 17 | 17 | 0 |
| Browser end-to-end (judge journey) | `tests/e2e/` | 18 | 18 | 0 |
| **Total** | | **73** | **73** | **0** |

Run them yourself at `/tests/` and `/tests/e2e/` (see README). `tests/run-node.mjs` runs the first three suites under Node ≥ 18. **It was not executed**, because Node is absent.

## Coverage against the specification (§44)

- **Core.** Seeded RNG, stream independence and distribution sanity. Population generation at all five sizes, attribute validation and group integrity. Product constraints (six failure modes, plus catalog acceptance). Utility decomposition. Probability distributions. Reason codes. Shared-data arithmetic. Baseline evaluation (resident and traveller outside options). Candidate evaluation. ARENA (10 challengers). Pareto dominance and non-dominated sorting. Optimisation outputs mutually non-dominated. Evidence hold.
- **Behavioural.** Price raises reduce affordability and adoption. More data improves sufficiency. Multilingual onboarding removes language friction, except for uncovered languages. Activation compatibility gates offers (`DEVICE_INCOMPATIBLE`). Competitor discounts change competitor utility only. Congestion lowers reliability. Group size changes pooled sufficiency, and the exact formula is checked. Equal allocation protects light users. These mechanisms are tested directly, not through noisy aggregates.
- **Reproducibility.** Equal seeds give equal cohorts. Equal inputs, seed and model version give equal core hashes, and a different seed gives a different hash. Common random numbers mean a price cut produces **0** twins switching away. A record replay is identical.
- **Integration.** Every hand-off is checked: WORLD → RADAR → GENESIS → MULTIVERSE → ARENA → EVOLUTION (ARENA hints seed it) → TRUTH → BOARDROOM. Records persist, and exports contain the 23 required fields.
- **Browser.** Homepage, homepage → lab, pilgrim preset, invalid-input error (`role=alert`), loading state (Run disabled while running), empty state, simulation, customer inspection, offer comparison, counterfactual, same-seed replay, stress-test matrix, Pareto view with point selection, evidence hold in TRUTH and BOARDROOM, JSON export contents, history, assistant, keyboard and accessible names (every visible control has a name), and mobile layout at 375 px with no horizontal overflow on five lab views or the homepage.

## Defects found by the tests and corrected
1. The illustrative competitor offer had 15-day validity, which policy C06 rejected. **Fix:** 15 days added to the supported validity options.
2. On mobile, the lab top bar overflowed by 23 px at 375 px. **Fix:** compact top bar under 560 px.
3. On mobile, long operation tags in EVOLUTION overflowed. **Fix:** tags wrap.
4. Two test-code bugs: a wrong `MouseEvent` constructor, and fetching a `blob:` URL that the page CSP blocks. **Fix:** corrected the tests to capture the Blob instead. The CSP was kept, because it is intended.
5. Found during manual verification: the assistant failed on "improve activation support" when the candidate already had in-person support. **Fix:** it now runs and explains a reverse counterfactual.
6. Found during manual verification: in Arabic RTL mode, the bidi algorithm garbled English punctuation. **Fix:** analytical content stays LTR, while the shell and navigation are RTL.
7. Found during manual verification: chart axis labels overlapped. **Fix:** adaptive label truncation and repositioned y-axis label.

## Manual verification (in the browser)
- All 14 lab views render without errors after a full run.
- All 13 presentation-mode steps run without errors, using about 7.5 s of compute.
- The twin inspector's narrative matches its utility table.
- A counterfactual (−10% price) moved 45 twins to the candidate and 0 away.
- An injection-style assistant prompt was routed to the help intent.
- Repeated full runs and replays of pilgrims / 1,000 / seed 2026 all produced hash `669f1d3d`, both with and without a memory-recalled candidate.

## Performance

Measured with `/tests/performance/` (pilgrims, seed 2026, default configuration). Times are in ms. Full-pipeline wall time includes the worker round-trip and structured cloning.

| Twins | Generate | 1 market run | Full pipeline | WORLD | RADAR | GENESIS | MULTIVERSE | ARENA | EVOLUTION | TRUTH | Max UI frame gap | Main heap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 100 | 5 | 5 | 970 | 9 | 14 | 59 | 41 | 34 | 689 | 62 | 0* | 5 MB |
| 500 | 11 | 15 | 3,258 | 15 | 29 | 81 | 108 | 38 | 2,865 | 113 | 0* | 7 MB |
| 1,000 | 24 | 31 | 2,283 | 26 | 40 | 129 | 130 | 45 | 1,774 | 124 | 139 | 13 MB |
| 5,000 | 36 | 31 | 3,075 | 46 | 168 | 80 | 561 | 214 | 1,794 | 183 | 67 | 24 MB |
| 10,000 | 73 | 40 | 3,893 | 76 | 314 | 77 | 1,115 | 403 | 1,662 | 182 | 117 | 44 MB |

\* A frame gap of 0 means no animation frames were sampled. This can happen while the browser pane is in the background, so the values are not meaningful at those sizes.

EVOLUTION time depends on how many feasible evaluations the run makes, not on population size, because it evaluates on a 500-twin group subsample. That is why the 500-twin run is slower than the 1,000-twin run. The main thread stays interactive because the pipeline runs in a Web Worker. The frame gaps above 100 ms come from rendering large results after the run, not from the computation itself. "Main heap" is the page's JS heap, not the worker's.

## Remaining limitations
- No calibration on real data. Every coefficient, preset, price and cost is illustrative.
- No real-world validation of any discovered need or product.
- The Arabic interface is partial: shell and navigation only.
- No LLM integration (by design the assistant is deterministic), no CLI, no HTTP API, no SQL database, no auth/RBAC.
- Tests ran in one Chromium-based browser only. Firefox and Safari are unverified.
- The EVOLUTION time limit (60 s) is a safety guard. If it ever fired, replays on slower hardware could differ. It never fired in any run.
- Screen-reader behaviour was checked structurally (names, roles, live regions, table alternatives for charts) but not with an actual screen reader.
- The Docker and Vercel/Railway configurations in `docs/deployment.md` are untested, and no public deployment exists.
