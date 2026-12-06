# Next steps

1. Complete the remaining enterprise scope from `docs/enterprise-feature-parity.md`: separate department dashboards, cost-center master data, multi-user approvals/RBAC, outcome ingestion, and Competition Mode.
2. Finish final slide render and speaker-note review; PPTX import/layout checks have passed, but native PowerPoint rendering was not run.
3. Create/verify the Canva-native version through a fresh Canva create job (the last generation's continuation token was rejected). The local editable PPTX already serves as the Canva-importable alternative.
4. Capture a final Boardroom screenshot with the persisted demo record and no credentials visible.
5. Record the recovery checkpoint commit and checksum manifest. Keep `.netlify/` local credentials untracked.
6. Maintain the MIM-1 training freeze unless the user explicitly unfreezes it.

## Restart the local API (PowerShell)
```powershell
cd C:\Projects\MIRAYA-AI
$env:MIRAYA_DB = Join-Path $env:USERPROFILE '.miraya\enterprise-demo.sqlite'
$env:MIRAYA_OPERATOR_TOKEN = 'set-a-local-operator-token'
& "$env:USERPROFILE\.miraya\venv\Scripts\python.exe" -m uvicorn services.api.app:app --host 127.0.0.1 --port 8000
```

The base model, Python virtual environment and adapter remain in `%USERPROFILE%\.miraya\`; avoid downloading duplicate weights. Training remains frozen.
