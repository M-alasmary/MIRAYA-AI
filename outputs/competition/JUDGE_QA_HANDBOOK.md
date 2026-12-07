# Judge Q&A handbook

## What is built?
An existing deterministic customer-society simulator, Node computational core, tool orchestrator and local inference runtime. The new FastAPI/SQLite workflow links completed experiments to an Opportunity Passport, eight departmental assessments, a reconciled research budget, executive decision and audit trail. The mathematics remains in the existing engine.

## What is MIM-1?
A QLoRA adapter fine-tuned on Qwen3-4B. The saved record shows 514 main steps. It is frozen and loaded by the local inference service. The model chooses bounded tools; the computational engine calculates results.

## What does 76% mean?
168/221 synthetic held-out MIRAYA-Bench v1 items scored correct, versus 101/221 for the base on the same benchmark. It is not an estimate of correct customer predictions. The per-item outputs and aggregates are saved under `models/evaluations/`.

## How does the application handle invalid outputs?
The orchestrator parses a structured call, checks the tool against the engine's available schema and validates arguments. It limits steps, time and retries, records tool events, checks numeric grounding, and enforces the synthetic-evidence gate. Invalid calls do not execute. These controls do not imply perfect reliability.

## Does MIRAYA predict Hajj customer behavior?
No. Its current pilgrim societies and behavioral coefficients are synthetic assumptions. Outputs support hypothesis comparison and research design, not demand or adoption claims.

## Are there customer studies, customers, contracts, partners or revenue?
None are claimed. The next step is buyer discovery and a consented multilingual pilot designed with an operator.

## What is the proposed business model?
Potential enterprise private deployment or commissioned seasonal research. Pricing, unit economics and willingness to pay are unvalidated.

## Why Saudi pilgrimage telecom?
It is a specific seasonal research context already implemented by MIRAYA's pilgrim cohort and Hajj/Ramadan scenarios. No official market sizing or retrieved statistics are used in this case.

## What did the optimizer show?
Across 30 paired synthetic seeds, evolutionary search's normalized hypervolume exceeded uniform random search by a mean 0.1713; the paired 95% t interval was 0.1202–0.2224 under the documented setup. It does not establish live market performance.

## What is still weak?
MIM-1 scored 3/24 in telecom knowledge, 12/22 in evidence governance, and 10/20 in product constraints. Customer validation, buyer economics, production hardening, multi-user identity, full Arabic localization, and independent accessibility/security reviews are open.

## What does an executive approval authorize?
The API records an operator decision for a controlled research pilot after required department support and a reconciled budget. It is not a purchase order, payment, commercial launch approval, or evidence that an external operator has authorized a pilot.

## How should judges treat the rubric?
The official Business and Technical scorecards are separate 100-point scales. The project team has not assigned its own competition marks. 195/200 is an internal readiness goal only.

## What would change the evidence status?
An appropriately consented study with pre-agreed measures for activation, comprehension, support and accessibility, plus documented business, finance, accounting, network, product and governance review.

## What Saudi official data are included?
The Observatory has ten normalized topic tables representing eight distinct official source products. Three GASTAT publications are preserved as raw PDFs; some CST material is sourced from official indexed report content because direct report downloads were inaccessible. Provider-level CST CX values are transcribed from its official indexed report. The CST violations extract is limited to its indexed summary. All tables carry source and reporting-period context and are research evidence, not customer records.

## Has the data validated the Pilgrim Connect opportunity?
No. GASTAT records 1,673,230 pilgrims in 2025 and CST reports seasonal mobile usage/performance aggregates. They help define a research context and synthetic scenario; they do not demonstrate need, adoption, attainable revenue or a forecast. A consented customer study is still required.
