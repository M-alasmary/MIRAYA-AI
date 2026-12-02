# MIRAYA architecture & UML

Every diagram below corresponds to code that exists in this repository. Components marked *(planned)* are **not implemented**.

## 1. System context

```mermaid
flowchart LR
  user([Telecom product / CX / strategy team]) -->|configures experiments, reads decisions| lab[MIRAYA Decision Lab<br/>browser]
  judge([Competition judge]) -->|reads| site[Public website]
  site --> lab
  lab -->|postMessage| worker[MIRAYA compute worker<br/>MIRAYA Core + Orchestrator]
  lab <-->|localStorage| store[(Institutional memory,<br/>param registry, audit)]
  src[(Official source pointers<br/>CST, SDAIA, GASTAT, MoHU, V2030, ITU, GSMA)] -.->|pointer only, nothing imported| lab
  research([Approved customer research *planned*]) -.->|learning workflow| lab
```

## 2. Component diagram

```mermaid
flowchart TB
  subgraph UI[src/ui]
    labjs[lab.js controller] --> views[views.js] --> charts[charts.js]
    labjs --> exporters[exporters.js]
  end
  subgraph ORCH[Orchestration]
    orch[orchestrator.js<br/>state machine, config validation, records, replay]
    agents[agents/index.js<br/>8 agents + contracts]
  end
  subgraph CORE[MIRAYA Core — src/core]
    rng[rng] --- stats[stats + k-means]
    pop[population / society / groups]
    beh[behavioral: utility, reasons]
    sim[simulation: MNL, group logit, experience]
    needs[needs: RADAR + hypotheses]
    prod[products: grammar, constraints, cost]
    gen[genesis: product generation]
    mv[multiverse: scenarios, counterfactual]
    adv[adversarial: ARENA]
    opt[optimization: NSGA-II]
    ev[evidence: TRUTH]
    kg[knowledge graph]
    mem[memory]
    reg[registry: models, params, governance, calibration]
    exp[explain]
    asst[assistant]
  end
  labjs -- worker messages --> wk[worker.js] --> orch --> agents --> CORE
  labjs --> exp & asst & kg & mem & reg
```

## 3. Deployment diagram

```mermaid
flowchart LR
  subgraph Host[Any static host or scripts/serve.ps1]
    files[HTML, CSS, ES modules, fonts, SVG]
  end
  subgraph Browser
    main[Main thread: UI, inspector, assistant, knowledge graph]
    w[Module Web Worker: orchestrator + core]
    ls[(localStorage)]
  end
  files -->|HTTP GET| main
  files -->|HTTP GET| w
  main <-->|structured clone| w
  main <--> ls
```

The app needs no backend. A FastAPI service, PostgreSQL and Docker are *(planned)*. A Dockerfile example is in `docs/deployment.md`; it is **untested**.

## 4. Multi-agent orchestration

```mermaid
stateDiagram-v2
  [*] --> Validate: runExperiment(config)
  Validate --> WORLD: config valid
  Validate --> [*]: INVALID_CONFIG (errors listed)
  WORLD --> RADAR --> GENESIS --> MULTIVERSE --> ARENA --> EVOLUTION --> TRUTH --> BOARDROOM --> Record
  Record --> [*]: status completed + coreResultsHash
  WORLD --> Stop: until = WORLD
  GENESIS --> Failed: INVALID_CANDIDATE / NO_FEASIBLE_CANDIDATE
  EVOLUTION --> EVOLUTION: generation loop (bounded: generations, evaluations, time, convergence)
  state "any stage" as any
  any --> Cancelled: UI terminates worker
```

Before an agent runs, the orchestrator checks the agent's `requires` keys. After it runs, it checks the `produces` keys. Each completed stage records `{agent, version, startedAt, durationMs, status, summary, outputs}`. That record is the real execution timeline shown in the lab. Retries are deliberately **not** performed: every stage is deterministic, so a retry would just repeat the same failure. Errors stop the pipeline with an actionable message instead.

## 5. Use cases

```mermaid
flowchart LR
  pm([Product manager]) --> UC1[Configure synthetic market] & UC2[Run pipeline] & UC3[Inspect twin decision] & UC4[Run counterfactual]
  exec([Executive]) --> UC5[Read BOARDROOM] & UC6[Ask MIRAYA Intelligence] & UC7[Choose Pareto preferences]
  ds([Data scientist]) --> UC8[Inspect models & parameters] & UC9[Replay experiment] & UC10[Export JSON/CSV]
  gov([Responsible-AI reviewer]) --> UC11[Review TRUTH evidence & hold] & UC12[Approve parameter version]
  judge([Judge]) --> UC13[Presentation mode]
```

## 6. Customer digital twin (class)

```mermaid
classDiagram
  class CustomerTwin {
    +string id  "T-00001"
    +bool synthetic = true
    +string segment, market, lang, ageBand, lifecycle
    +string groupId; int groupSize; string groupRole; float influence
    +float budget; string spendingBand; float priceSens; float flexibility
    +float dailyDataGB, voiceDailyMin, videoShare; bool gaming
    +float reliabilityPref, roamingNeed, roamingDailySAR
    +string device; bool esimCapable
    +float digitalLiteracy; bool accessibilityNeed; string supportPref
    +float brandLoyalty, switchingCost, riskTolerance, decisionUncertainty, activationTolerance, competitorSensitivity, serviceExpectation
    +int tripDays; float travelFreq; string mobility
    +float sharePreference, contributionShare
    +ExistingPlan existingPlan
    +Taste taste
    +float satisfaction; array history
  }
  class Group { +string id; int size; string market; int tripDays; int[] members; float dailyDemandGB; float sharedBudget }
  class Taste { +float price; data; lang; group }
  class ExistingPlan { +float costSAR; dataGB; int validityDays; float satisfaction }
  CustomerTwin --> Taste
  CustomerTwin --> ExistingPlan
  Group "1" o-- "1..*" CustomerTwin
```

Dynamic state, such as satisfaction and events like `ACTIVATION_FAILURE_DAY1`, `DATA_EXHAUSTED_DAYn` and `TOP_UP_DAYn`, is produced by `simulateExperience`. It is shown in the inspector.

## 7. Product configuration (class)

```mermaid
classDiagram
  class TelecomOffer {
    +string id, name; string brand ("own"|"competitor"); string kind ("individual"|"group")
    +string targetSegment
    +float priceSAR; float dataGB; float sharedPoolGB
    +int minGroupSize, maxGroupSize, validityDays; float voiceMin
    +Activation activation
    +string[] languages; bool multilingualOnboarding; bool accessibility
    +string support ("none"|"digital"|"hotline"|"in_person")
    +bool spendingCap; string allocationRule ("none"|"free"|"equal")
    +bool roaming; string[] addOns; bool illustrative = true
    +string origin; string parentId
  }
  class Activation { +bool physicalSim; bool esim }
  class Component { +string slot; string label; string[] addresses }
  class ConstraintRule { +string code; string text; check(offer, params) bool }
  TelecomOffer --> Activation
  TelecomOffer ..> Component : componentsOf()
  ConstraintRule ..> TelecomOffer : validateOffer()
```

## 8. Experiment state

```mermaid
stateDiagram-v2
  [*] --> running
  running --> completed: all 8 stages
  running --> completed_until_X: until option
  running --> failed: agent error / contract violation
  running --> cancelled: worker terminated
  completed --> stored: ExperimentStore.save (sealed, immutable)
  stored --> replayed: replayRecord → hash comparison
  stored --> exported: JSON / CSV / Markdown
  stored --> deleted: explicit user action (audited)
```

## 9. Simulation sequence (one market run)

```mermaid
sequenceDiagram
  participant M as MULTIVERSE
  participant S as runMarket
  participant B as Behavioral engine
  participant G as Group intelligence
  M->>S: cohort, offers, scenario, params, CRN draws
  loop each group
    S->>B: evaluate every twin × alternative (utility + components + facts)
    alt group size > 1 and a group offer exists
      S->>G: V_g = Σ w·U (group offers), V_ind = Σ w·logsum(individual)
      G-->>S: stage probabilities; leader draw picks stage; member draws pick individual offers
    else
      S->>S: MNL softmax; twin draw picks alternative
    end
    S->>B: rejection reasons for non-adopters of the candidate
  end
  S-->>M: shares, revenue, contribution, fit, exhaustion, subgroups, reasons, detail
```

## 10. Optimisation activity

```mermaid
flowchart TD
  A[Base genome from GENESIS candidate] --> B[Seed: base + ARENA-hint variants + random mutations]
  B --> C{Constraint engine}
  C -- infeasible --> R[Record violation codes; constraint-dominated]
  C -- feasible --> D[Simulate normal + adverse scenario on group subsample; cache by genome]
  D --> E[5 objectives]
  E --> F[Non-dominated sort + crowding]
  F --> G{Stop? generations / evaluations / time / Pareto unchanged ×4}
  G -- no --> H[Tournament → SBX/uniform crossover → typed mutation] --> C
  G -- yes --> I[Pareto archive + history + random-search baseline + hypervolume]
```

## 11. Data flow

```mermaid
flowchart LR
  presets[(presets)] --> WORLD --> pop[(cohort)]
  catalog[(illustrative catalog)] --> RADAR
  pop --> RADAR --> needs[(needs, hypotheses)] --> GENESIS
  GENESIS --> cand[(candidates)] --> MULTIVERSE --> runs[(scenario results, detail)]
  runs --> ARENA --> hints[(failures, mitigation hints)] --> EVOLUTION --> pareto[(Pareto set)]
  runs & pareto & hints --> TRUTH --> evidence[(hold, variability, sensitivity, research)]
  evidence --> BOARDROOM --> record[(experiment record)] --> memory[(localStorage)] --> KG[knowledge graph] --> GENESIS
```

## 12. Persistence model ("ERD")

MIRAYA has no SQL database in this prototype. Its persistence is four JSON collections in browser `localStorage`. SQLite and PostgreSQL are *(planned)*.

```mermaid
erDiagram
  EXPERIMENT_RECORD ||--o{ OFFER_ENTRY : offers
  EXPERIMENT_RECORD ||--o{ NEED_SUMMARY : needs
  EXPERIMENT_RECORD ||--o{ HYPOTHESIS : hypotheses
  EXPERIMENT_RECORD ||--o{ RESEARCH_ITEM : research
  EXPERIMENT_RECORD }o--|| PARAM_VERSION : "params snapshot (modelVersion)"
  PARAM_VERSION ||--o{ PARAM_VERSION : parent
  EVIDENCE_RECORD }o--o{ EXPERIMENT_RECORD : "approvedEvidence at run time"
  AUDIT_ENTRY }o--|| EXPERIMENT_RECORD : "saved / deleted"
  EXPERIMENT_RECORD { string experimentId PK; string createdAt; json config; json params; string coreResultsHash; string integrity }
  PARAM_VERSION { string version PK; json params; string status; string provenance; string approvedBy }
  EVIDENCE_RECORD { string id PK; string evidenceClass; string provenance }
  AUDIT_ENTRY { string at; string action; json details }
```

Keys: `miraya.memory.experiments.v1`, `miraya.memory.evidence.v1`, `miraya.memory.audit.v1`, `miraya.registry.params.v1`, `miraya.registry.learning.v1`.

## 13. Knowledge-graph schema

```mermaid
flowchart LR
  SEGMENT -- HAS_NEED --> NEED
  COMPONENT -- ADDRESSES --> NEED
  OFFER -- CONTAINS --> COMPONENT
  OFFER -- TARGETS --> SEGMENT
  OFFER -- REJECTED_FOR --> REASON
  EXPERIMENT -- STUDIED --> SEGMENT
  EXPERIMENT -- TESTED / PRODUCED_PARETO --> OFFER
  EXPERIMENT -- SUPPORTS_HYPOTHESIS --> HYPOTHESIS
  HYPOTHESIS -- CONCERNS --> NEED
  HYPOTHESIS -- REQUIRES_VALIDATION --> RESEARCH
  EXPERIMENT -- RECOMMENDS_RESEARCH --> RESEARCH
  EXPERIMENT -- ENCOUNTERED_VIOLATION --> CONSTRAINT
  SCENARIO -- AFFECTS --> SEGMENT
  EXPERIMENT -- HAS_EVIDENCE_CLASS --> EVIDENCE
```

Implemented queries: `offersAddressingNeed`, `feasibleComponents`, `recurringRejectionReasons`, `experimentsForSegment`, `researchForEvidenceGaps`. Agents use retrieval through `ExperimentStore.digestFor(preset)`. GENESIS then adds the last same-preset preference pick as a *recalled* candidate after re-validating it against current constraints.

## 14. Governance approval workflow

```mermaid
sequenceDiagram
  participant R as Research finding (fixture or approved)
  participant T as TRUTH / registry
  participant H as Human approver
  R->>T: ingestFinding (schema check)
  T->>T: verify provenance (synthetic-fixture | approved-research | reject)
  T->>T: identify affected parameters (bounds check)
  T->>T: proposeUpdate → new version id (…-fixture)
  T->>T: evaluate: same cohort & draws, old vs new params
  T->>H: comparison table
  H->>T: approve with name (required)
  T->>T: register version (status approved, not active); log
  H->>T: activate explicitly (confirm) → new experiments only
  Note over T: historical records keep their params snapshot → replay unchanged
```

## Implemented vs planned

| Planned (not implemented) | Notes |
|---|---|
| FastAPI service, OpenAPI | The JS module API + worker protocol is the documented API |
| Next.js / React / TypeScript build | Not possible without Node on this machine |
| Ollama / LLM adapter | Assistant is deterministic |
| Neo4j, MLflow, Mesa, pymoo | Lightweight equivalents implemented natively |
| SQLite / PostgreSQL, auth, RBAC | Browser storage only |
| Calibrated ML on real data | No real data; segmentation is unsupervised on synthetic cohorts |
| Social graphs / peer influence | Only within-group influence is modeled |
