# Model card — MIRAYA hybrid intelligence (current)

**Status:** MIM-1 adapter is frozen and configured for local inference. New training is disabled by project policy. The adapter is used through the bounded MIRAYA orchestrator; it does not replace the deterministic computational engines.

## System components

| Component | Role | Evidence and limitations |
|---|---|---|
| MIRAYA-BHV | Existing transparent random-utility customer-choice model (MNL plus group choice) | Coefficients are declared assumptions; no empirical calibration or real-customer prediction claim. See the preserved [historical behavioral-model card](model-card-behavioral-v1.md). |
| Foundation model | Qwen3-4B, Hugging Face revision `1cfa9a7208912126459214e8b04321603b3df60c`, Apache-2.0 | General pretrained model. Its outputs are not an authoritative source for simulation calculations. |
| MIM-1 | 4-bit NF4 QLoRA supervised fine-tuning of Qwen3-4B, 514 completed optimizer steps; rank 16 adapter | Adapter lives outside the repository at `%USERPROFILE%\.miraya\runs\main-v1\adapter`. SHA-256: `cb445e988c06e4c1e520e66ee44834a61052b2ac643b3f8b2723b535ca5a8d06`. Adapter file license and redistribution rights must be checked against the dataset terms before redistribution. |
| MIRAYA Core and orchestrator | Existing Node computational engine and controlled planning / tool execution | Validates tool names and arguments before execution, bounds retries and runtime, and applies deterministic evidence governance. The engine remains the sole numerical authority. |

## Intended use

Bilingual telecom research assistance, hypothesis discovery, choosing among the allowlisted MIRAYA tools, interpreting verified tool results, and proposing research follow-up. Simulated cohorts are synthetic. Customer-facing, financial, legal, eligibility or launch decisions require independent human review and appropriate real-world evidence.

## Training and data

The completed run used MTID-v1 with QLoRA SFT and the selected Qwen chat template. The saved training status reports 514/514 main steps and validation loss 0.02179. This status and the adapter are preserved. Further training, replacement, or deletion is frozen. Training data are largely generated from the deterministic engine and do not constitute observed customer behavior. Dataset provenance, license, and limitations are recorded in the dataset documentation.

## Evaluation and benchmark methodology

The original MIRAYA-Bench v1 held-out set contains 221 items across 11 categories. The base model and MIM-1 evaluations use the same benchmark file (`data/benchmarks/miraya-bench-v1.jsonl`) and saved result files in `models/evaluations/`. No benchmark items were altered for this comparison. These are synthetic task evaluations, not customer validation.

| Measure | Qwen3-4B base | MIM-1 |
|---|---:|---:|
| Overall exact benchmark score | 101/221 (45.7%; 95% CI 39.3–52.3%) | 168/221 (76.0%; 95% CI 70.0–81.2%) |
| Absolute score difference | — | +30.3 percentage points |
| Relative score difference vs base | — | +66.3% |
| Structured output validity | 61/86 (70.9%) | 79/86 (91.9%) |
| Tool selection accuracy | 37/86 (43.0%) | 81/86 (94.2%) |
| Correct tool arguments | 28/86 (32.6%) | 73/86 (84.9%) |
| Fully grounded answers | 95/107 (88.8%) | 105/107 (98.1%) |

The adapter results have significant weaknesses despite the overall gain: telecommunications knowledge was 3/24 (12.5%), evidence governance 12/22 (54.5%), product constraints 10/20 (50.0%), and Arabic 16/20 (80.0%). Structured tool argument validity within the relevant benchmark category was 14/14; the broader 86-item schema-validity measure was 79/86. These denominators are different and must not be conflated.

Saved inference efficiency for this run: model load 29.5 seconds, first-token latency 0.6 seconds, decode 8.3 tokens/second, peak GPU memory 4.51 GB on an RTX 4070 SUPER, greedy decoding and batch size one. These are single-run measurements, not service-level guarantees.

## Application safeguards

Raw model benchmark scores are reported separately from application safeguards. The application uses an allowlisted tool bridge with strict argument validation, bounded orchestration, tool error retry limits, time and step budgets, deterministic numerical-grounding checks and a non-overridable synthetic-evidence hold. Enterprise decisions require an authenticated operator and explicit recorded decision. These controls reduce execution risk but do not establish model reliability or real-world validity. Non-tool or malformed responses do not execute actions; unavailable inference returns an error while the deterministic Decision Lab remains available.

## Known limitations and prohibited claims

- No real customer outcome or commercial adoption accuracy is established.
- Synthetic society distributions and behavioral coefficients are illustrative assumptions.
- Benchmark items are synthetic and finite; benchmark accuracy is not a probability that a customer forecast is correct.
- Arabic evaluation is small, and dialect, accessibility, and code-switching coverage are limited.
- Telecom knowledge and evidence governance remain weak categories.
- Adapter and dataset redistribution terms need separate review; the Qwen base license alone does not license all training material.
- Do not present simulated outcomes as observed demand, market share, revenue, profit, customer validation, or launch authorization.
- No claim of 99% schema validity is supported.

## Model registry

The machine-readable registry is `models/registry/models.json`. It retains the base model and earlier pilot model and selects MIM-1 for the existing local inference runtime. Model and adapter files remain under `%USERPROFILE%\.miraya\`; evaluation JSON and JSONL output artifacts remain in `models/evaluations/`.


## Saudi official-data retrieval integration (2026-12-07)

MIM-1 remains selected for local inference and strictly frozen; no new fine-tuning or adapter mutation occurred for this integration. The read-only knowledge index now includes row-level records from ten normalized Saudi topic CSV tables representing eight distinct official source products. Dataset hits preserve source URL, publisher, reporting period, unit and population denominator. Authenticated `/saudi-data/catalog` and `/saudi-data/{dataset_id}` endpoints expose the manifest and read-only rows; the department route registry is persisted in SQLite. Retrieval uses the existing allowlisted `search_knowledge` tool and remains subordinate to deterministic tool/schema validation and numerical grounding.

The dataset extracts are not part of MTID-v1 and have not been used to train MIM-1. GASTAT 2025 digital-use marginals are independently sampled in a separately named synthetic Saudi reference preset; no individual-level correlations are asserted. Other population characteristics remain illustrative. Some CST sources were only available as rendered/indexed summaries. The CX provider scores were subsequently transcribed from CST official indexed report content; the source file itself was not downloaded. Operator-level Meqyas results remain absent. The CST violations report URL yielded a generic shell, and the shell is not treated as report data. The CST CX Index table is sourced from indexed official report content; it is an extracted CSV, not the original PDF. See the [Saudi data acquisition notes](../data/saudi-open-data/README.md) and current manifest.
