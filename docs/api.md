# MIRAYA API

MIRAYA has no HTTP service in this prototype; a FastAPI service is *planned*. The documented interfaces are:

1. the **MIRAYA Core module API**: pure ES modules, environment-agnostic, usable from the browser, a Worker or Node ≥ 18;
2. the **compute-worker message protocol** used by the Decision Lab.

## 1. Orchestrator — `src/orchestrator.js`

| Function | Purpose |
|---|---|
| `runExperiment(config, { params?, until?, onProgress?, shouldStop?, memoryHint?, approvedEvidence? }) → state` | Validates and runs WORLD → BOARDROOM (or up to `until`). Throws `INVALID_CONFIG` with `errors[]`. Agent failures return `state.status = 'failed'` with `state.error`. |
| `normalizeConfig(input)` / `validateConfig(config) → string[]` | Defaults and bounds checking |
| `buildRecord(state)` | Persistable record (`schema: miraya.experiment.v1`) |
| `coreResultsHash(state)` | Reproducibility fingerprint |
| `replayRecord(record) → { identical, originalHash, replayHash, state }` | Re-runs the stored config with the stored params |
| `DEFAULT_CONFIG`, `LIMITS`, `STAGES` | Constants |

**Config** (all optional except preset, size and seed):

```js
{ preset: 'pilgrims'|'tourists'|'students'|'gamers'|'families'|'small_business', size: 20..10000, seed: number|string(1–40),
  overrides: { budgetMult, budgetSigma, dailyDataMult, tripDaysMean, groupSizeMean },
  primaryScenario: 'normal', marketOverrides: { competitorDiscount: 0..0.6, congestion: 0..1 },
  scenarios: [...ids ≤ 12], replicates: 1..5, candidateId, candidatePatch: { priceSAR, sharedPoolGB, dataGB, maxGroupSize, validityDays, activation, multilingualOnboarding, accessibility, support, spendingCap, allocationRule },
  evolution: { populationSize 6..40, maxGenerations 1..30, maxEvaluations 10..600, timeLimitMs ≤ 120000, patience, sampleTwins },
  truth: { variability: { replicates, maxSize }, sensitivity: { delta, maxTwins } },
  weights: { adoption, contribution, affordability, robustness, underserved } }
```

## 2. Core engines — `src/core/*`

| Module | Key exports |
|---|---|
| `rng.js` | `Rng(seed, stream)` (uniform, normal, gamma, betaMean, lognormalMedian, weighted, …), `STREAMS`, `uniformsFor`, `hashValue`, `stableStringify` |
| `stats.js` | `mean, sd, quantile, gini, histogram, bootstrapProportion, smd, softmax, logSumExp, kmeans` |
| `model.js` | `DEFAULT_PARAMS`, `MODEL_EQUATIONS`, `MULTILINGUAL_PACK`, `getParam`, `withParam` |
| `population.js` | `generatePopulation(cfg)`, `validatePopulationConfig`, `summarizePopulation`, `segmentPopulation` |
| `products.js` | `COMPONENTS`, `CONSTRAINT_RULES`, `normalizeOffer`, `validateOffer`, `lineCost`, `designPointEconomics`, `describeOffer`, `diffOffers`, `componentsOf` |
| `behavioral.js` | `evaluateOffer(twin, offer, ctx)`, `evaluateOutside`, `evaluateDelay`, `rejectionReasons`, `REASONS`, `REASON_TEXT` |
| `simulation.js` | `runMarket(popl, offers, scenario, params, { candidateId, draws, groupFilter, detail })`, `decisionDraws`, `buildContext`, `simulateExperience`, `groupSubsample` |
| `needs.js` | `discoverNeeds(popl, catalog, scenario, params)`, `generateHypotheses`, `NEED_DEFS` |
| `genesis.js` | `generateProducts({ popl, radar, catalog, params, memoryHint })`, `featureRules`, `quickEvaluate` |
| `multiverse.js` | `compareScenarios(...)`, `runCounterfactual(popl, catalog, candidate, scenarioId, changes, params)`, `applyChanges`, `COUNTERFACTUAL_LIMITS` |
| `adversarial.js` | `runArena(popl, catalog, candidate, params, { baseScenario })`, `buildChallengers`, `MITIGATIONS` |
| `optimization.js` | `evolve({ popl, catalog, base, params, budget, hints })`, `dominates`, `nondominatedSort`, `crowding`, `paretoFilter`, `hypervolume2D`, `preferencePick`, `OBJECTIVES` |
| `evidence.js` | `assessEvidence(...)`, `cohortVariability`, `parameterSensitivity`, `HOLD_LABEL`, `DECISION_STATUSES` |
| `explain.js` | `explainTwin(popl, offers, scenario, params, twinId, candidateId)` |
| `knowledge.js` | `KnowledgeGraph` (`seedDomain`, `ingestExperiment`, the 5 queries), `buildGraph(records)` |
| `memory.js` | `ExperimentStore(adapter)` (`save`, `get`, `list`, `verify`, `delete`, `digestFor`, `addEvidence`, `auditLog`), `ResultCache`, `MemoryAdapter` |
| `registry.js` | `MODEL_REGISTRY`, `GOVERNANCE_REGISTRY`, `ParamRegistry`, `ingestFinding`, `proposeUpdate`, `approveProposal` |
| `assistant.js` | `answer(question, state, tools)`, `route`, `sanitize`, `SUGGESTIONS` |

Example (Node ≥ 18 or a browser module):

```js
import { runExperiment } from './src/orchestrator.js';
const s = runExperiment({ preset: 'pilgrims', size: 1000, seed: 2026 });
console.log(s.boardroom.headline, s.coreResultsHash); // "... HOLD FOR CUSTOMER VALIDATION." "669f1d3d"
```

## 3. Worker protocol — `src/worker.js`

Request: `{ id, type, payload }`. Responses: `{ id, type: 'progress', evt }`, `{ id, type: 'result', ...data, ms }` or `{ id, type: 'error', error: { message, code, violations } }`.

| type | payload | result |
|---|---|---|
| `run` | `{ config, params, until?, memoryHint?, approvedEvidence? }` | `{ state, cached? }`; progress events `stage-start`, `stage-done`, `stage-failed` |
| `counterfactual` | `{ changes, scenarioId?, replicates? }` | `{ result }` on the last run's cohort |
| `arena` | `{ offer? }` | `{ result }` (validated offer) |
| `compare` | `{}` | candidate comparison on the full cohort |
| `compareParams` | `{ paramsA, paramsB }` | learning-workflow evaluation |
| `replay` | `{ record }` | `{ identical, originalHash, replayHash, timeline }` |

Unknown types are rejected with `UNSUPPORTED`. To cancel, the UI calls `Worker.terminate()`.

## 4. Command line

A CLI is *not implemented*. With Node installed, the test runner `tests/run-node.mjs` is provided but **unexecuted**, and any script can import the modules as above.
