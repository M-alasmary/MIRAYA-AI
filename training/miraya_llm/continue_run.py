"""Continue the pilot, main epoch and single held-out evaluation on one local GPU."""
import argparse
import hashlib
import json
import math
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import psutil
from .common import REPO, RUNS_DIR, BASE_MODEL_DIR

STATUS = REPO / "TRAINING_STATUS.json"
LOGS = RUNS_DIR.parent / "logs"


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def status(phase, **updates):
    data = read(STATUS)
    data.update(phase=phase, updated_at=datetime.now(timezone.utc).isoformat(), **updates)
    tmp = STATUS.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf8")
    tmp.replace(STATUS)


def run(label, module, *args):
    command = [sys.executable, "-m", module, *args]
    status(label, current_command=subprocess.list2cmdline(command))
    with (LOGS / (label + ".log")).open("a", encoding="utf8") as out, (LOGS / (label + ".err")).open("a", encoding="utf8") as err:
        subprocess.run(command, cwd=REPO, stdout=out, stderr=err, check=True)


def verify(name, steps):
    root = RUNS_DIR / name
    m = read(root / "run_manifest.json")
    if m.get("global_steps") != steps or not math.isfinite(m["final_eval_loss"]) or not m["probe_max_abs_delta"] > 0:
        raise RuntimeError(f"Incomplete or invalid training evidence for {name}")
    weights = root / "adapter" / "adapter_model.safetensors"
    with weights.open("rb") as f:
        digest = hashlib.file_digest(f,"sha256").hexdigest()
    return dict(steps=steps, adapter=str(weights.parent), sha256=digest, val_loss=m["final_eval_loss"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot-pid", type=int)
    a = parser.parse_args()
    if a.pilot_pid and psutil.pid_exists(a.pilot_pid):
        p = psutil.Process(a.pilot_pid)
        if "pilot-v1" not in " ".join(p.cmdline()):
            raise RuntimeError("Pilot PID belongs to a different process")
        p.wait()
    pilot = verify("pilot-v1",20)
    pred = RUNS_DIR / "pilot-v1" / "validation-predictions.json"
    status("pilot_trained",pilot=pilot)
    if not pred.exists():
        run("pilot_validation","training.miraya_llm.validate_adapter","--adapter",pilot["adapter"])
    predictions = read(pred)
    expected = {(r["language"],r["turn_type"],r["category"]) for r in map(json.loads,(REPO/"training/datasets/mtid-v1/val.jsonl").read_text(encoding="utf8").splitlines())}
    if {(r["language"],r["turn"],r["category"]) for r in predictions} != expected:
        raise RuntimeError("Incomplete pilot validation predictions")
    calls = [r for r in predictions if "exact_call" in r]
    metrics = dict(exact=sum(r["exact_call"] for r in calls), schema_valid=sum(r["schema_valid"] for r in calls), total=len(calls))
    if not metrics["exact"]:
        raise RuntimeError("Pilot produced zero exact tool calls. Inspect validation predictions before main training.")
    status("pilot_validated",pilot_validation=metrics)
    name = "main-v1"
    root = RUNS_DIR / name
    manifest = root / "run_manifest.json"
    if not manifest.exists() or read(manifest).get("global_steps") != 514:
        command = ["--run-name",name,"--max-len","2464","--epochs","1","--save-steps","25","--eval-steps","100","--val-limit","507"]
        if any((root/"checkpoints").glob("checkpoint-*")):
            command.append("--resume")
        run("main_training","training.miraya_llm.train",*command)
    main_result = verify(name,514)
    status("main_trained",main=main_result)
    label = "miraya-llm-4b-v1"
    result = REPO / "models/evaluations" / ("bench-"+label+".json")
    if not result.exists():
        run("final_evaluation","training.miraya_llm.evaluate","--label",label,"--adapter",main_result["adapter"])
    summary = read(result)
    rows = [json.loads(l) for l in result.with_name(result.stem+"-outputs.jsonl").read_text(encoding="utf8").splitlines()]
    bench = [json.loads(l) for l in (REPO/summary["bench"]).read_text(encoding="utf8").splitlines()]
    if [r["id"] for r in rows] != [r["id"] for r in bench] or len(rows)!=221 or sum(r["score"]["correct"] for r in rows)!=summary["overall"]["k"]:
        raise RuntimeError("Held-out result failed integrity checks")
    status("main_evaluated",final_benchmark=summary["overall"],current_command=None)


if __name__ == "__main__":
    os.environ["HF_HUB_OFFLINE"]="1"
    try:
        main()
    except Exception as exc:
        status("training_needs_attention",error=str(exc))
        raise
