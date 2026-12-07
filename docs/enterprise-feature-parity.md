# MIRAYA feature parity and enterprise extension

Updated 2026-12-07. This inventory distinguishes existing capabilities from the enterprise workflow added in the recovery branch. It is not a claim that every enterprise feature in the Project 195 prompt is complete.

## Preserved and connected existing capabilities

| Capability | Existing entry point / implementation | Current status |
|---|---|---|
| MIRAYA Core simulations and customer societies | Decision Lab; `services/engine/experiment.mjs` | Preserved; Enterprise Boardroom submits to the same engine through `/experiments`. |
| Behavioral customer model, scenario and product tools | Node computational core and 35 validated tool registry | Preserved. Core calculations remain authoritative. |
| Existing Decision Lab | `lab/index.html` | Preserved and linked to Enterprise Boardroom. |
| Local base model and MIM-1 adapter | `services/inference/runtime.py`; `%USERPROFILE%\.miraya\runs\main-v1\adapter` | MIM-1 selected in registry, load verified on RTX 4070 SUPER. Further training frozen. |
| Controlled model tool execution | `services/orchestrator/agent.py`, schemas and tool registry | Existing allowlisted bounded execution path retained; malformed output does not authorize arbitrary actions. |
| Retrieval and deterministic fallback | Knowledge service and original deterministic application | Kept available on inference failure. |
| Evaluation evidence | `models/evaluations/bench-base-qwen3-4b.json`, `bench-miraya-llm-4b-v1.json` | Original files and item-level outputs preserved. |

## Persistent enterprise additions

| Workflow record | Persistence / guard |
|---|---|
| Opportunity Passport | Linked to a complete owned simulation; synthetic provenance is explicit. |
| Department routing | Eight owner-entered assessments; operator permission required. |
| Dedicated research budget | Halala integer amounts; department allocations plus reserve must equal total. |
| Executive decision | Role-gated, rationale required and audited. A research-pilot approval requires affirmative Hajj & Umrah, Finance, Accounting, Network and Product support and a reconciled budget. |
| Customer outcome plan | Requires a recorded executive decision; cohort, hypothesis, measures, threshold and duration persist. A held opportunity can only keep a draft plan. |
| AI audit trail | Inference tool events, validity and completion are recorded. |

## Not yet implemented / not verified

The enterprise workspace is a working prototype, not the full Project 195 platform. There is not yet a general enterprise customer genome, source-ingestion product, semantic multilingual retrieval evaluation suite, per-department financial dashboards, cost-center master data, board multi-user approval workflow, customer outcome ingestion or outcome tracking, SSO/RBAC administration, or Competition Mode. Finance and Accounting currently operate in the shared review and reconciled-budget workflow rather than separate comprehensive dashboards. The new MIM-1 API is request/response rather than streamed and has no API cancellation route. These items must not be presented as completed.

No actual customer study, telecom partnership, commercial adoption, revenue, ROI, or business outcome has been established. Synthetic simulations and benchmark performance are not customer validation.
## Saudi-data checkpoint note (2026-12-07)
Current acquisition: ten topic extracts representing eight distinct official source products. The CX report contains indexed official values, now represented by 109 provider/indicator rows; direct PDF retrieval failed. Do not repeat the prior claim that all CX numeric values are absent. Separately, do not call the 10 topic tables ten distinct official datasets.
