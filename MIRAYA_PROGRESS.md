# MIRAYA release status, 5 December 2026
The local competition replay and persistent experiment service have passed verification. Production release remains open.

## Model recovery
MIM uses Qwen/Qwen3-4B revision 1cfa9a7208912126459214e8b04321603b3df60c, Apache-2.0, four-bit NF4 and rank-16 QLoRA. MTID-v1 contains 4111 training, 507 validation and 467 test rows. Tool-call supervision covers 15 of 35 tools. After numerical normalization 123 validation prompts match training templates. Inspect validation scores in that context.

The 20-step pilot adapter SHA-256 is fc527a8a6e8e18b44409d48db6f551cff07ed2d7fafe8bffdd32eed11687158b. Reloaded pilot validation yielded 12 exact tool calls and 22 schema-valid calls out of 27. Pilot validation loss was 0.708315. Base held-out accuracy was 101/221. Main training resumed from checkpoint 25 and progressed beyond the previous interruption. Monitor the live logs in the shared .miraya directory. Full MIM scores, final model selection and activation remain outstanding. The registry identifies the pilot as experimental.

## Verified implementation
The original eight bounded agent stages execute the innovation loop. The FastAPI service runs the existing Node engine and persists jobs, stages and completed experiment records in SQLite. It enforces operator/viewer access, queue and submission limits, strict configuration, and per-job timeouts. Same-seed replay produced the same core hash across service restarts in the API integration test. A standalone bilingual recorded competition experience is available in demo/index.html. The evidence status is HOLD FOR CUSTOMER VALIDATION.

55 engine tests passed. The 35-tool registry smoke runner reported zero failures. The in-app browser ran all 18 end-to-end cases successfully. The API integration test passed, including role enforcement, rejected invalid configuration, two real computations, matching hashes and reads after restart. A single local engine run per size took 0.565 s for 100 twins, 2.305 s for 1000 and 4.316 s for 10000. These timings exclude HTTP and are not service-level targets.

## Decisions and remaining release criteria
Keep MIM inference separate from the deterministic CPU experiment process. Preserve the full original offline lab. Single-process SQLite is adequate for the tested research deployment. The API and original browser lab are separate entry points. The container definition has not been built locally. A public production deployment, managed persistence, end-to-end backup restoration, tenant isolation, complete bilingual lab, all twelve specialized roles, live model operations UI, semantic retrieval, model-controlled agent acceptance tests, additional predictive models and evaluation of 50000/100000 twins remain outstanding. Real customer predictive validity requires consented field research. Competition readiness of the recorded replay does not confer production readiness.

## Recovery
Repository C:\Projects\MIRAYA-AI. Preliminary recovery 71ba5c1. Training workflow bce5e94. Pre-change checkpoint f01d9ac. After interruption check worker processes before running the continuation module from NEXT_STEPS.md. The continuation module verifies pilot predictions, resumes the saved optimizer checkpoint and runs the final held-out evaluation. Inspect main_training.err and TRAINING_STATUS.json. Installation, API contracts, backup and single-worker container instructions are in docs/experiment-service.md.

Phase III added the same-origin persistent experiment page and repeated Pilgrim optimization across seeds 2026–2055. Mean paired hypervolume difference was +0.17133, with a 95% paired t interval of +0.12023 to +0.22244. This is a synthetic optimization metric. See MIRAYA_RELEASE_CHECKLIST.md for open release gates.
Phase IV verified migration to schema v2, named-owner isolation, cancellation and recovery from a persisted interrupted record. Training reached at least step 44 of 514 during inspection.
Live monitoring verified step 59/514, checkpoint 50 persisted and adapter hashed. At 23:35:20 Riyadh available RAM was 85 MiB. Browser and container verification deferred during memory pressure. Read-only snapshot: scripts/monitor-training.ps1. Pass -Record to append an event.
