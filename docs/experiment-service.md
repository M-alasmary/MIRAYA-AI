# MIRAYA experiment service
Run one Uvicorn worker per database. This service is a single-operator research deployment. The operator can submit budgeted simulations and the viewer can read the shared experiment history. Store distinct random bearer tokens in MIRAYA_OPERATOR_TOKEN and MIRAYA_VIEWER_TOKEN via the deployment secret store. Missing credentials deny access. Use HTTPS at any external ingress. Use a separate deployment and database for each organization.

From the repository root, run the following in the environment containing FastAPI, Uvicorn and Pydantic. Install the pinned versions from services/api/requirements.txt when setting up a fresh environment. Node 24 must be on PATH.

    python -m uvicorn services.api.app:app --host 127.0.0.1 --port 8000 --workers 1

The OpenAPI schema is at /openapi.json. POST /experiments accepts preset, size and seed. Poll GET /experiments/{id} for status, current agent, structured result and Markdown report. GET /experiments lists recent records. A token with the viewer role can retrieve results after restarting the browser. The service requeues interrupted calculations on restart.

SQLite schema version 1 persists each experiment ID, validated JSON configuration, status, stage, result, error and submission time. Set MIRAYA_DB to choose the storage path. Back up with SQLite's online backup API, or stop the worker and take a consistent database and WAL snapshot. Restore to a separate volume and verify history and one replay.

For an isolated container build from the repository root:

    docker build -f services/api/Dockerfile -t miraya-experiments .
    docker run --rm -p 127.0.0.1:8000:8000 -v miraya-state:/state -e MIRAYA_OPERATOR_TOKEN -e MIRAYA_VIEWER_TOKEN miraya-experiments

The simulation container requires no GPU. The static landing page, laboratory and recorded competition demo can be hosted separately. Publish only index.html, assets, lab, src, data and demo after reviewing the data distribution rights. The recorded demo also opens directly from disk. Current release limits include single-process scheduling and shared-role credentials. Multi-user tenancy, identity-provider integration, managed database migration and production restore testing remain outstanding.

Set MIRAYA_OPERATOR_TOKENS to a JSON object mapping named owners to distinct bearer tokens. Keep legacy operator/viewer credentials only for the shared workspace. Schema v2 migrates prior records to that workspace. Cancellation is idempotent, aborts publication of the final result and stops the subprocess at an observed stage boundary. Interrupted running jobs are recomputed from their saved seed and configuration.
