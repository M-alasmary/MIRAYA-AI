# MIRAYA recovery and implementation status — 2026-12-07

## Model preservation
MIM-1 remains frozen at the preserved 514/514 steps. No training or fine-tuning was started during Saudi data acquisition. The historical baseline and trained adapter artifacts, benchmark reports and original model files remain unchanged.

## Saudi open data milestone
Permanent project: `C:\Projects\MIRAYA-AI`; branch: `recovery/project195-20261207-012518`. Added `data/saudi-open-data/` with 10 normalized topic CSVs from **8 distinct official statistical source products** (not 10 independent downloads). Three GASTAT source PDFs are preserved verbatim under `raw/`. Dataset 01 CX measures are transcribed from CST’s official indexed 2025 report page; its report file was inaccessible via direct HTTP. Dataset 10’s direct target yielded a generic CST page shell; its normalized values are restricted to the official indexed summary. Manifest and README state the distinctions and limitations.

The validation script reports 10/10 topic tables passing; zero exact duplicate rows, source/hash and configured cross-field checks pass. This is a scoped mechanical audit, not a near-duplicate, semantic, full-PDF or denominator-independence certification. Missing values are not filled. The Observatory at `data/saudi-open-data/index.html` reads actual CSV rows, shows provenance/period/unit/limitations, renders a numeric chart from the selected extract, searches and exports CSV. Its EN/AR switch localizes primary labels and directions; some metric names/content remain in the source language.

Added authenticated read-only API catalog/data endpoints and persistent department route registry. MIM-1’s existing retrieval can query these rows with citations; no training corpus or model update is involved. Added one deterministic `saudi_general_consumers` population preset using GASTAT ICT marginals sampled independently. Other pilgrim, regional, gamer, shopper and affordability cohorts have not yet been separately calibrated to official data. Original population presets and Decision Lab engines remain present.

## Competition artifacts
Editable 25-slide data-edition deck: `outputs/competition/pptx/MIRAYA_Telethon_2026_Saudi_Data_Edition.pptx`; 25 speaker-note sections verified; SHA-256 `9c1c9ff99d97b244839bf80d22f38266412f82409a705d1e5a99891f19508556`. Timed script remains 5:45. Canva import is a distinct editable design: https://www.canva.com/d/WeJlsuA7C8Au7xK (25 pages). The deck includes official Saudi indicators, source and evidence-boundary notes, original application captures and benchmark/scientific results. Updated qualitative separate scorecard assessment awards no unsupported marks. No fresh Observatory screenshot has been captured.

## Executed verification
- Open-data validation: 10 passed, 0 failed.
- Node core/behavior/integration: 56 passed, 0 failed.
- 35 tool smoke checks: 35 passed, 0 failed.
- Python API, workflow, governance and persistence: 12 passed.
- Python compilation and Observatory JS syntax check: passed.
- The stale browser server prevented a fresh browser rerun; prior 55 browser checks are historical, not reported as newly run. Live API service also needs restart for new routes; endpoint tests passed through FastAPI TestClient.

## Remaining scope and blockers
The acquired set has 8 distinct official products and 3 raw downloadable source publications; other items are explicitly sourced report extracts. The regulator CX report PDF and full violation report download were not accessible through their URLs. Full regional interactive map, operator benchmarking beyond published CX indicators, dashboard drill-downs, broader departmental insight views, more official-data simulation cohorts, end-to-end Pilgrim Connect conversion workflow, new Observatory screenshot, full in-product Arabic localization and live browser/API restart checks remain. Do not represent them as complete. No production validation, real customers, provider revenue/expenses, actual budgets, or commercial outcomes are claimed.

## Git recovery
This milestone is being checkpointed on `recovery/project195-20261207-012518`; prior ancestry retains baseline `5dd395c` and Phase II checkpoint `c671f83`. Keep `.netlify/` credentials and generated intermediate render files out of Git. Training remains frozen.
