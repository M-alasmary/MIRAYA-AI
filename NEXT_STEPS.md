# Restart from permanent storage
In PowerShell:
```powershell
Set-Location C:\Projects\MIRAYA-AI
$py = "$env:USERPROFILE\.miraya\venv\Scripts\python.exe"
Get-CimInstance Win32_Process | Where-Object CommandLine -match 'training\.miraya_llm\.evaluate'
```
Collect the original run's summary and outputs after completion. Verify all 221 IDs, category counts and recomputed totals. If the original run exits without usable output, the original evaluator has no persisted item checkpoint. Reproduce from the permanent checkout:
```powershell
& $py -m training.miraya_llm.evaluate --label base-qwen3-4b
```
Complete numeric, evidence, seed, near-duplicate and bilingual review. Smoke configuration after validation:
```powershell
& $py -m training.miraya_llm.train --run-name smoke-v1 --max-len 1024 --max-steps 10 --limit 512 --val-limit 32 --save-steps 5 --eval-steps 10
```
For an interrupted run with a valid saved checkpoint, append --resume to the same command. Verify gradient and parameter updates. Pilot and main training require full-context coverage. Integration and platform verification follow model evaluation.

Pilot resume, only when the worker has stopped and a checkpoint exists:
```powershell
& $py -m training.miraya_llm.train --run-name pilot-v1 --max-len 2464 --limit 160 --val-limit 64 --save-steps 5 --eval-steps 10 --epochs 1 --resume
& $py -m training.miraya_llm.validate_adapter --adapter "$env:USERPROFILE\.miraya\runs\pilot-v1\adapter"
```
