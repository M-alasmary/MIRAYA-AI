param([switch]$Record)

$started = [Diagnostics.Stopwatch]::StartNew()
$repo = Split-Path $PSScriptRoot
$root = Join-Path $env:USERPROFILE '.miraya'
$run = Join-Path $root 'runs/main-v1'
$progress = Get-Content (Join-Path $root 'logs/main_training.err') -Tail 60 |
  Select-String '(?<step>\d+)/(?<total>\d+) \[.*?,\s*(?<pace>[\d.]+)s/it\]' | Select-Object -Last 1
$metrics = Get-Content (Join-Path $run 'metrics.jsonl') -Tail 1 | ConvertFrom-Json
$checkpoint = Get-ChildItem (Join-Path $run 'checkpoints') -Directory -Filter 'checkpoint-*' |
  Sort-Object { [int]($_.Name -replace '^checkpoint-','') } -Descending | Select-Object -First 1
$workers = @(Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object {
  $_.CommandLine -match 'training\.miraya_llm\.train --run-name main-v1'
})
$os = Get-CimInstance Win32_OperatingSystem
$gpu = nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits |
  ConvertFrom-Csv -Header utilization_pct,vram_used_mib,vram_total_mib
$step = [int]$metrics.step
$total = 514
$pace = $null
if ($progress) {
  $groups = $progress.Matches[0].Groups
  $step = [int]$groups['step'].Value
  $total = [int]$groups['total'].Value
  $pace = [double]::Parse($groups['pace'].Value,[Globalization.CultureInfo]::InvariantCulture)
}
$snapshot = [ordered]@{
  timestamp = Get-Date -Format o
  workstream = 'training'
  task = 'main-v1'
  operation = 'Sample local training and hardware telemetry'
  status = if ($workers.Count) {'running'} elseif (Test-Path (Join-Path $run 'adapter/adapter_model.safetensors')) {'adapter_present'} else {'inactive'}
  duration_seconds = [math]::Round($started.Elapsed.TotalSeconds, 3)
  git_checkpoint = git -C $repo rev-parse --short HEAD
  artifact = $checkpoint.FullName
  result = @{
    worker_ids = @($workers.ProcessId)
    step = $step
    total = $total
    progress_pct = [math]::Round(100 * $step / $total, 2)
    latest_checkpoint_directory = $checkpoint.Name
    recent_seconds_per_step = $pace
    estimated_remaining_seconds = if ($workers.Count -and $pace) {[math]::Round(($total-$step)*$pace)}
    loss = $metrics.loss
    loss_step = $metrics.step
    gpu = $gpu
    ram_used_mib = [math]::Round(($os.TotalVisibleMemorySize-$os.FreePhysicalMemory)/1024)
    ram_total_mib = [math]::Round($os.TotalVisibleMemorySize/1024)
  }
}
if ($Record) {
  $snapshot | ConvertTo-Json -Depth 6 -Compress | Add-Content (Join-Path $repo 'MIRAYA_EXECUTION_TIMELINE.jsonl')
}
$snapshot | ConvertTo-Json -Depth 6
