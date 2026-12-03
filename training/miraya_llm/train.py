"""MIRAYA-LLM QLoRA supervised fine-tuning (assistant-turn-only loss) on MTID-v1.

Examples:
  python -m training.miraya_llm.train --run-name smoke --max-steps 10 --limit 64
  python -m training.miraya_llm.train --run-name pilot --limit 800 --epochs 1
  python -m training.miraya_llm.train --run-name main-v1 --epochs 1
  python -m training.miraya_llm.train --run-name main-v1 --resume        # continue from the last checkpoint
Graceful stop: create the file <run_dir>/STOP — the trainer saves a checkpoint and exits.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import hashlib
import json
import os
import random
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from .common import BASE_MODEL_DIR, BASE_MODEL_ID, DATASET_DIR, RUNS_DIR, encode_sample, load_jsonl


def parse_args():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--run-name", required=True)
    p.add_argument("--dataset", default=str(DATASET_DIR))
    p.add_argument("--limit", type=int, default=None, help="use only the first N training samples (pilot / smoke)")
    p.add_argument("--val-limit", type=int, default=200)
    p.add_argument("--max-len", type=int, default=2048)
    p.add_argument("--epochs", type=float, default=1.0)
    p.add_argument("--max-steps", type=int, default=-1)
    p.add_argument("--lr", type=float, default=1e-4)
    p.add_argument("--rank", type=int, default=16)
    p.add_argument("--alpha", type=int, default=32)
    p.add_argument("--dropout", type=float, default=0.05)
    p.add_argument("--grad-accum", type=int, default=8)
    p.add_argument("--eval-steps", type=int, default=50)
    p.add_argument("--save-steps", type=int, default=50)
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--resume", action="store_true")
    a = p.parse_args()
    if not (8 <= a.rank <= 128 and a.alpha > 0 and 0 <= a.dropout < 0.5 and 0 < a.lr < 1e-2 and 256 <= a.max_len <= 8192 and a.grad_accum >= 1):
        p.error("hyper-parameter out of the supported range")
    if a.run_name in ("", ".", ".."):
        p.error("run name must identify a child of the runs directory")
    if not all(ch.isalnum() or ch in "-_." for ch in a.run_name):
        p.error("--run-name may contain only letters, digits, - _ .")
    return a


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    a = parse_args()
    import torch
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    from transformers import (AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, Trainer, TrainerCallback, TrainingArguments)
    from transformers.trainer_utils import get_last_checkpoint

    run_dir = RUNS_DIR / a.run_name
    if run_dir.exists() and not a.resume and any(run_dir.iterdir()):
        sys.exit(f"Run directory {run_dir} already exists. Use --resume or a new --run-name (successful runs are never overwritten).")
    last = get_last_checkpoint(str(run_dir / "checkpoints")) if a.resume and (run_dir / "checkpoints").is_dir() else None
    if a.resume and not last:
        sys.exit("No resumable checkpoint found for this run")
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "STOP").unlink(missing_ok=True)
    random.seed(a.seed)
    torch.manual_seed(a.seed)
    if not torch.cuda.is_available():
        sys.exit("CUDA GPU not available — training requires the NVIDIA GPU.")

    ds = Path(a.dataset)
    tok = AutoTokenizer.from_pretrained(BASE_MODEL_DIR)
    tok.padding_side = "right"

    def encode_split(name: str, limit: int | None):
        rows = load_jsonl(ds / f"{name}.jsonl")
        rng = random.Random(a.seed)
        if name == "train":
            rng.shuffle(rows)
        if limit and limit < len(rows):
            groups = defaultdict(list)
            for row in rows:
                groups[(row["category"], row["language"], row["turn_type"])].append(row)
            if limit >= len(groups):
                chosen = [group.pop(rng.randrange(len(group))) for group in groups.values()]
                remaining = [row for group in groups.values() for row in group]
                rows = chosen + rng.sample(remaining, limit - len(chosen))
                rng.shuffle(rows)
            else:
                rows = rng.sample(rows, limit)
        enc, dropped = [], 0
        for r in rows:
            e = encode_sample(tok, r["messages"], a.max_len)
            if e is None:
                dropped += 1
            else:
                enc.append(e)
        return enc, dropped, len(rows)

    train, tr_drop, tr_total = encode_split("train", a.limit)
    val, va_drop, va_total = encode_split("val", a.val_limit)
    tok_stats = {"train_samples": len(train), "train_dropped_too_long": tr_drop, "train_tokens": sum(len(x["input_ids"]) for x in train),
                 "train_target_tokens": sum(x["n_target"] for x in train), "val_samples": len(val), "val_dropped_too_long": va_drop,
                 "max_len_seen": max(len(x["input_ids"]) for x in train)}
    print(json.dumps(tok_stats), flush=True)

    bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
    t_load = time.time()
    model = AutoModelForCausalLM.from_pretrained(BASE_MODEL_DIR, quantization_config=bnb, dtype=torch.bfloat16, device_map="cuda:0", low_cpu_mem_usage=True)
    load_s = time.time() - t_load
    model.config.use_cache = False
    model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True, gradient_checkpointing_kwargs={"use_reentrant": False})
    target = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]
    lcfg = LoraConfig(r=a.rank, lora_alpha=a.alpha, lora_dropout=a.dropout, target_modules=target, bias="none", task_type="CAUSAL_LM")
    model = get_peft_model(model, lcfg)
    probe_name, probe = next((n, p) for n, p in model.named_parameters() if "lora_B." in n and p.requires_grad)
    probe_initial = probe.detach().float().cpu().clone()
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total = sum(p.numel() for p in model.parameters())

    class Collator:
        def __call__(self, batch):
            L = max(len(b["input_ids"]) for b in batch)
            pad = tok.pad_token_id
            ids = [b["input_ids"] + [pad] * (L - len(b["input_ids"])) for b in batch]
            lab = [b["labels"] + [-100] * (L - len(b["labels"])) for b in batch]
            att = [[1] * len(b["input_ids"]) + [0] * (L - len(b["input_ids"])) for b in batch]
            batch_inputs = {"input_ids": torch.tensor(ids), "labels": torch.tensor(lab), "attention_mask": torch.tensor(att)}
            # Only project positions that predict supervised tokens into the large Qwen vocabulary.
            positions = (batch_inputs["labels"][:, 1:] != -100).any(dim=0).nonzero().flatten()
            batch_inputs["logits_to_keep"] = positions
            batch_inputs["shift_labels"] = batch_inputs["labels"][:, positions + 1].contiguous()
            return batch_inputs

    metrics_path = run_dir / "metrics.jsonl"

    class Monitor(TrainerCallback):
        def __init__(self):
            self.t0 = time.time()
            try:
                import pynvml
                pynvml.nvmlInit()
                self.h = pynvml.nvmlDeviceGetHandleByIndex(0)
                self.nv = pynvml
            except Exception:
                self.nv = None

        def on_log(self, args, state, control, logs=None, **kw):
            rec = {"time": datetime.now(timezone.utc).isoformat(), "step": state.global_step, "epoch": round(state.epoch or 0, 4), "elapsed_s": round(time.time() - self.t0, 1),
                   "gpu_mem_alloc_gb": round(torch.cuda.memory_allocated() / 2**30, 2), "gpu_mem_peak_gb": round(torch.cuda.max_memory_allocated() / 2**30, 2), **(logs or {})}
            if self.nv:
                u = self.nv.nvmlDeviceGetUtilizationRates(self.h)
                m = self.nv.nvmlDeviceGetMemoryInfo(self.h)
                rec.update(gpu_util_pct=u.gpu, gpu_device_mem_used_gb=round(m.used / 2**30, 2))
            with open(metrics_path, "a", encoding="utf-8") as f:
                f.write(json.dumps(rec) + "\n")

        def on_step_end(self, args, state, control, **kw):
            if (run_dir / "STOP").exists():
                control.should_save = True
                control.should_training_stop = True

    targs = TrainingArguments(output_dir=str(run_dir / "checkpoints"), per_device_train_batch_size=1, per_device_eval_batch_size=1, gradient_accumulation_steps=a.grad_accum,
                              num_train_epochs=a.epochs, max_steps=a.max_steps, learning_rate=a.lr, lr_scheduler_type="cosine", warmup_steps=0.05, weight_decay=0.0,
                              bf16=True, logging_steps=5, eval_strategy="steps", eval_steps=a.eval_steps, save_strategy="steps", save_steps=a.save_steps, save_total_limit=4,
                              optim="paged_adamw_8bit", seed=a.seed, data_seed=a.seed, report_to=[],
                              gradient_checkpointing=True, gradient_checkpointing_kwargs={"use_reentrant": False}, remove_unused_columns=False, dataloader_num_workers=0)
    trainer = Trainer(model=model, args=targs, train_dataset=train, eval_dataset=val, data_collator=Collator(), callbacks=[Monitor()])

    try:
        git = subprocess.run([os.environ.get("MIRAYA_GIT", "git"), "rev-parse", "HEAD"], cwd=Path(__file__).resolve().parents[2], capture_output=True, text=True).stdout.strip()
    except Exception:
        git = None
    base_rev = json.loads((BASE_MODEL_DIR / "miraya_revision.json").read_text()) if (BASE_MODEL_DIR / "miraya_revision.json").exists() else {}
    manifest = {"run_name": a.run_name, "started_at": datetime.now(timezone.utc).isoformat(), "base_model": BASE_MODEL_ID, "base_revision": base_rev.get("revision"), "method": "QLoRA SFT (4-bit NF4, double quant, bf16 compute, assistant-turn-only loss)",
                "lora": {"r": a.rank, "alpha": a.alpha, "dropout": a.dropout, "target_modules": target}, "trainable_params": trainable, "total_params_reported": total,
                "args": vars(a), "dataset": {"path": str(ds), "train_sha256": sha256_file(ds / "train.jsonl"), "val_sha256": sha256_file(ds / "val.jsonl"), **tok_stats},
                "model_load_seconds": round(load_s, 1), "git_commit": git, "torch": torch.__version__, "cuda": torch.version.cuda, "gpu": torch.cuda.get_device_name(0)}
    (run_dir / "run_manifest.json").write_text(json.dumps(manifest, indent=2))
    print(json.dumps({"trainable_params": trainable, "model_load_s": round(load_s, 1)}), flush=True)

    torch.cuda.reset_peak_memory_stats()
    t0 = time.time()

    result = trainer.train(resume_from_checkpoint=last)
    dur = time.time() - t0
    probe_delta = (probe.detach().float().cpu() - probe_initial).abs().max().item()
    if not (probe_delta > 0 and torch.isfinite(torch.tensor(probe_delta))):
        raise RuntimeError("LoRA probe did not acquire a finite nonzero update")
    ev = trainer.evaluate()
    adapter_dir = run_dir / "adapter"
    model.save_pretrained(adapter_dir, safe_serialization=True)
    tok.save_pretrained(adapter_dir)
    stopped = (run_dir / "STOP").exists()
    summary = {"finished_at": datetime.now(timezone.utc).isoformat(), "train_seconds": round(dur, 1), "probe": probe_name, "probe_max_abs_delta": probe_delta, "global_steps": result.global_step, "train_loss": result.training_loss,
               "final_eval_loss": ev.get("eval_loss"), "peak_gpu_mem_gb": round(torch.cuda.max_memory_allocated() / 2**30, 2), "stopped_early_by_user": stopped,
               "resumed_from": last, "adapter_dir": str(adapter_dir)}
    manifest.update(summary)
    (run_dir / "run_manifest.json").write_text(json.dumps(manifest, indent=2))
    print(json.dumps(summary), flush=True)


if __name__ == "__main__":
    main()
