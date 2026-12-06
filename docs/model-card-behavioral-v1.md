# Model card — MIRAYA behavioral choice model (MIRAYA-BHV 1.0.0) and model registry

## Model details
- **Type:** additive random-utility model with heterogeneous taste multipliers. Individual choice is multinomial logit; group choice is an influence-weighted two-stage logit.
- **Owner:** MIRAYA team (team lead: Mohammed Alasmary). Competition prototype.
- **Version:** 1.0.0. Parameters live in `src/core/model.js`; versions live in the browser parameter registry.
- **Training:** none. **This model was not trained and is not a foundation model.** Its coefficients are declared assumptions.
- **Calibration:** none. Updates are possible only through the approved evidence workflow (TRUTH → registry → human approval).

## Intended use
Hypothesis discovery, structured comparison of product configurations, research prioritisation and teaching decision transparency, all on **synthetic** cohorts.

## Prohibited use
- Predicting, scoring or targeting real individuals.
- Setting real prices.
- Credit, eligibility or any rights-affecting decision.
- Presenting outputs as market evidence.
- Issuing commercial authorization from synthetic results.

## Data
No training or evaluation dataset exists. Cohorts are generated at run time from illustrative presets (`data/presets.js`), and catalogs are fictional fixtures (`data/catalog.js`). Source pointers to CST, SDAIA, GASTAT, the Ministry of Hajj and Umrah, Vision 2030, the ITU and the GSMA are recorded for future approved retrieval, but **no content was imported**.

## Evaluation
- **Mechanism tests** (`tests/unit/behavior.test.js`) check the effects of price, data, multilingual support, device compatibility, competitor discounts, congestion, group size and allocation, the reason codes, and that utility decomposes exactly into its components.
- **Reproducibility tests** check seeds, hashes, replay and common random numbers.
- **Sensitivity:** TRUTH reports one-at-a-time ±25% swings on every run.
- **Predictive accuracy is not evaluated.** There is no real outcome data to evaluate it against.

## Assumptions and limitations
- Linear additivity.
- Independence of irrelevant alternatives within the individual nest.
- Gumbel errors.
- The group leader carries 1.6× influence.
- No word-of-mouth or social diffusion.
- Static preferences within a run.
- Reason codes explain *the model*, not real motives.
- Illustrative thresholds.
- Contribution ≠ profit.

## Ethical considerations
The model optimises for an underserved subgroup (low digital literacy) as a separate objective. ARENA includes accessibility and consumer-protection challengers. TRUTH reports subgroup disparities. Language coverage is explicit: Hausa and Swahili are deliberately *not* covered by the multilingual pack, so the gap stays visible.

## Model registry (in-app: Model Inspector)

| Model | Version | Architecture | Status |
|---|---|---|---|
| MIRAYA-BHV | 1.0.0 | Random utility + MNL + two-stage group logit | Approved for synthetic exploration only |
| MIRAYA-POP | 1.0.0 | Seeded hierarchical sampler | Approved for synthetic exploration only |
| MIRAYA-FIN | 1.0.0 | Variable cost / contribution model | Approved for synthetic exploration only |
| MIRAYA-SEG | 1.0.0 | Seeded k-means++ (k = 4) | Approved for synthetic exploration only |
| MIRAYA-EVO | 1.0.0 | Constrained NSGA-II + random-search baseline | Approved for synthetic exploration only |
| MIRAYA-TRUTH | 1.0.0 | Replication, sensitivity, coverage, rule-based evidence gate | Approved for synthetic exploration only |

Each registry entry records purpose, intended and prohibited use, training and calibration methodology, data provenance, evaluation metrics, assumptions, known limitations and approval status. Parameter versions also record parent, provenance, approver, change log and a hash. Historical experiment records embed their full parameter snapshot, so registry changes never alter replays.
