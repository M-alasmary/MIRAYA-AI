# MIRAYA recovery and implementation status — 2026-12-07

## Frozen model and verified artifacts
MIM-1 is frozen at 514/514 optimization steps; no training process was started. The recorded final benchmark remains unchanged: base Qwen3-4B 101/221 (45.7%, 95% CI 39.3–52.3); MIM-1 168/221 (76.0%, 95% CI 70.0–81.2); +30.3 percentage points, +66.3% relative. Raw held-out metrics: schema 79/86 (91.9%), selection 81/86 (94.2%), arguments 73/86 (84.9%), Arabic 16/20 (80%), evidence governance 12/22 (54.5%). These are synthetic benchmark measures only. The adapter hash is `cb445e988c06e4c1e520e66ee44834a61052b2ac643b3f8b2723b535ca5a8d06`; path `%USERPROFILE%\\.miraya\\runs\\main-v1\\adapter`.

The permanent checkout `C:\Projects\MIRAYA-AI` preserves the Phase I commit `5dd395c`, Phase II checkpoint `c671f83` in its ancestry, Git history, and original assets; the original temporary checkout remains untouched. The copy and repository were previously verified independent of the temporary path. Recovery commits: `00b1e1a` (implementation and artifacts), `951a4de` (presentation source), `8be25f3` (verified delivery scope), `92e5a9f` (remaining enterprise gaps).

## Completed implementation
- Active model registry uses the saved MIM-1 adapter; historical/base entries and original evaluation files are preserved.
- Local MIM-1 loaded successfully after API restart on the RTX 4070 SUPER using 4-bit NF4 (2.62 GiB allocated). A live tool call retrieved and cited official source `SRC-CST-1`; response governance reported grounded. `/ai/status` reports `training: frozen`.
- Numerical grounding safeguard now withholds model responses when numeric claims are not supported by tool results. Explicit official-source requests rank only the official-source registry; if none is retrieved, a source-based answer is withheld. Existing allowlists, argument schemas, bounded orchestration and deterministic fallback remain.
- FastAPI/SQLite persist linked experiments, Opportunity Passports, 8 departmental reviews, a halala-reconciled research budget, gated/rationale-bearing executive decisions, audit entries and customer outcome plans. Hajj/Umrah owns the draft outcome plan.
- Existing Decision Lab and Node simulation engine remain authoritative and accessible; Enterprise Boardroom is linked into the app.
- Model card is current; historical behavioral model card retained.
- Live synthetic demonstration: experiment `0cedd202d19943d6b46210a962319086`, passport `b08fe0d49f684c43aa8db4b12f143413`; 100 synthetic pilgrim agents, seed 20261207; full existing engine workflow ran. 8 reviews, illustrative SAR 8,000 budget, executive HOLD, draft plan with 4 measures, and 12 audit records persisted. This is not customer validation or real funding.

## Verification actually executed
- Node engine: 55 passed, 0 failed.
- In-browser Chromium harness: 55 passed, 0 failed, 1.78 seconds.
- Python API and governance tests: 8 passed; Python compilation passed.
- Live MIM-1 inference: adapter loaded; `search_knowledge` executed; official `SRC-CST-1` cited; governance marked the response grounded; training still frozen.
- Live Core simulation-to-enterprise workflow completed and persistent record read back.
- PPTX finalized and imported using Artifact Tool: 20 slides, 20 non-empty notes parts, 16:9; layout and geometry checks had zero findings. SHA-256 `0d79241c65aa9e19ed35ac5f5e223402f8587677914ce98292b41d4b35b73bb5`.
- Runtime resources at check: RTX 4070 SUPER, 4,208 MiB VRAM used; Windows RAM 15.3/31.8 GiB available; C: had 262.6 GiB free at final check.

## Presentation package
`outputs/competition/pptx/MIRAYA_Telethon_2026_verified.pptx` is an editable, Canva-importable alternative with 20 slides, authentic Decision Lab and Enterprise Boardroom screenshots, appendix, 20 note sections and a 15-part 5:45 pitch. Supporting files: timed script, business case, Judge Q&A, exact official dual-scorecard assessment, persisted demonstration record and screenshots. Canva-native generation completed, but content review found that it omitted the supplied MIM-1 and scientific-result metrics and instead said “NO PERFORMANCE METRIC SUPPLIED.” That version is not delivered as verified. The editable, accurate PPTX is importable into Canva as the safe alternative.

## Project scope and limits
This implements a working prototype slice, not the full Project 195 platform. There are no full department-specific dashboards, multi-user enterprise approvals/RBAC, customer outcome ingestion, Competition Mode, customer validation, partnership, production security certification, revenue, ROI or measured commercial outcomes. The new chat endpoint is request/response rather than streamed and has no API cancellation route. Department assessments and cost estimates are operator-entered; budget is illustrative. The full Arabic product localization and broader backend/knowledge platform remain incomplete. See `docs/enterprise-feature-parity.md`.



