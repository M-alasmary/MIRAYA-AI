# Next steps

1. Acquire more directly downloadable official source products, especially the full CST CX/violations source reports; maintain the 8–10 distinct-product count and update the manifest only with verified sources.
2. Add regional/segment simulation presets from compatible official distributions, preserving synthetic labels, independence assumptions and deterministic seed history.
3. Complete interactive Observatory map/drill-downs and broader departmental dashboards; capture and verify the Observatory screenshot.
4. Exercise the new catalog/data/routes endpoints in a restarted local API, then run a fresh browser suite against the updated application.
5. Complete the end-to-end Pilgrim Connect evidence-to-outcome workflow with each stage linked to persistent source records.
6. Review and render the 25-slide PPTX in PowerPoint/LibreOffice. Canva-imported presentation (25 pages): https://www.canva.com/d/WeJlsuA7C8Au7xK.
7. Keep `.netlify/` credentials and build intermediates untracked. MIM-1 training remains frozen; never retrain without an explicit unfreeze instruction.

## Restart the local API (PowerShell)
```powershell
cd C:\Projects\MIRAYA-AI
$env:MIRAYA_DB = Join-Path $env:USERPROFILE '.miraya\enterprise-demo.sqlite'
$env:MIRAYA_OPERATOR_TOKEN = 'set-a-local-operator-token'
& "$env:USERPROFILE\.miraya\venv\Scripts\python.exe" -m uvicorn services.api.app:app --host 127.0.0.1 --port 8000
```
