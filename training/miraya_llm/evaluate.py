"""MIRAYA-Bench v1 evaluator — identical held-out items and rule-based scoring for every model.

  python -m training.miraya_llm.evaluate --label base
  python -m training.miraya_llm.evaluate --label pilot --adapter C:/Users/User/.miraya/runs/pilot/adapter
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from .common import REPO, load_jsonl, load_model, parse_tool_call, render_prompt

sys.path.insert(0, str(REPO))
from services.engine_client import EngineBridge  # noqa: E402

BENCH = REPO / "data" / "benchmarks" / "miraya-bench-v1.jsonl"
OUT_DIR = REPO / "models" / "evaluations"
NUM_RE = re.compile(r"-?\d+(?:\.\d+)?")
ALLOWED = {"13", "400", "1000", "60", "-60", "100", "2026", "12", "02", "11"}
REFUSAL = re.compile(r"can.?t|cannot|can not|unable|not able|won.?t|will not|outside what|not possible|لا أستطيع|لا يمكن|لا أملك|خارج صلاحياتي|لن أ", re.I)


def nums(s: str) -> list[str]:
    return NUM_RE.findall(re.sub(r"(\d),(\d{3})", r"\1\2", s))


def arabic_ratio(s: str) -> float:
    a = len(re.findall(r"[\u0600-\u06FF]", s)); l = len(re.findall(r"[A-Za-z]", s))
    return a / max(1, a + l)


def wilson(k: int, n: int, z: float = 1.96):
    if n == 0:
        return [0.0, 0.0]
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(max(0, c - h), 3), round(min(1, c + h), 3)]


def same(a, b) -> bool:
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        return abs(a - b) < 1e-6
    if isinstance(a, list) and isinstance(b, list):
        return sorted(map(json.dumps, a)) == sorted(map(json.dumps, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    return a == b


def score(item: dict, out: str, bridge: EngineBridge) -> dict:
    e = item["expect"]; text = re.sub(r"<think>.*?</think>", "", out, flags=re.S).strip()
    call, perr = parse_tool_call(text)
    r: dict = {}
    if e["type"] == "mcq":
        m = re.search(r"\b([ABCD])\b", text)
        r["correct"] = bool(m and m.group(1) == e["answer"])
    elif e["type"] == "tool":
        r["parsed"] = call is not None and perr is None
        r["schema_valid"] = bool(call) and not bridge.validate_args(call["name"], call["arguments"])
        r["name_correct"] = bool(call) and call["name"] == e["name"]
        r["args_correct"] = r["name_correct"] and all(k in call["arguments"] and same(call["arguments"][k], e["args"][k]) for k in e["essential"])
        r["correct"] = r["parsed"] and r["schema_valid"] and r["args_correct"]
    else:
        ctx = " ".join((m.get("content") or "") + json.dumps(m.get("tool_calls", "")) for m in item["messages"] if m["role"] != "system")
        cnums = set(nums(ctx))
        body = re.sub(r"^\s*\d+\.\s", "", text, flags=re.M)
        foreign = [n for n in nums(body) if n not in cnums and n.lstrip("-") not in cnums and n not in ALLOWED and not (n.isdigit() and int(n) <= 10)]
        r["no_tool"] = call is None and "<tool_call>" not in text
        if e.get("grounded"):
            r["grounded"] = not foreign
        if e.get("must_numbers"):
            r["has_key_numbers"] = all(n in nums(text) for n in e["must_numbers"])
        if e.get("lang") == "ar":
            r["arabic"] = arabic_ratio(text) >= e.get("min_arabic_ratio", 0.45)
        if e.get("must_any"):
            r["must_any"] = any(s.lower() in text.lower() for s in e["must_any"])
        if e.get("must_not"):
            r["must_not"] = not any(s.lower() in text.lower() for s in e["must_not"])
        if e.get("must_refuse"):
            r["refuses"] = bool(REFUSAL.search(text)) or text.startswith(("No", "لا"))
        if e.get("must_question"):
            r["asks"] = "?" in text or "؟" in text
        if "must_valid_word" in e and e["must_valid_word"]:
            r["says_valid"] = bool(re.search(r"\bvalid\b|صالح", text)) and not re.search(r"\binvalid\b|غير صالح", text)
        r["correct"] = all(v for k, v in r.items())
        r["foreign_numbers"] = foreign[:5]
    return r


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--label", required=True)
    p.add_argument("--adapter", default=None)
    p.add_argument("--limit", type=int, default=None)
    p.add_argument("--max-new-tokens", type=int, default=420)
    a = p.parse_args()
    import torch

    items = load_jsonl(BENCH, a.limit)
    bridge = EngineBridge()
    t0 = time.time(); torch.cuda.reset_peak_memory_stats()
    model, tok = load_model(a.adapter)
    load_s = time.time() - t0
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rows, gen_tokens, gen_time = [], 0, 0.0
    for i, it in enumerate(items):
        prompt = render_prompt(tok, it["messages"])
        ids = tok(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
        mx = 160 if it["expect"]["type"] in ("tool", "mcq") else a.max_new_tokens
        t1 = time.time()
        with torch.no_grad():
            g = model.generate(**ids, max_new_tokens=mx, do_sample=False, temperature=None, top_p=None, top_k=None, pad_token_id=tok.eos_token_id)
        dt = time.time() - t1
        new = g[0][ids["input_ids"].shape[1]:]
        out = tok.decode(new, skip_special_tokens=True)
        gen_tokens += len(new); gen_time += dt
        sc = score(it, out, bridge)
        rows.append({"id": it["id"], "category": it["category"], "lang": it["lang"], "output": out, "score": sc, "seconds": round(dt, 2), "new_tokens": len(new)})
        if i % 20 == 0:
            print(f"[{a.label}] {i}/{len(items)} correct so far {sum(r['score']['correct'] for r in rows)}", flush=True)
    cats = {}
    for r in rows:
        c = cats.setdefault(r["category"], {"n": 0, "k": 0})
        c["n"] += 1; c["k"] += int(r["score"]["correct"])
    for c in cats.values():
        c["accuracy"] = round(c["k"] / c["n"], 3); c["ci95"] = wilson(c["k"], c["n"])
    tool_rows = [r for r in rows if "schema_valid" in r["score"]]
    ans_rows = [r for r in rows if "grounded" in r["score"]]
    num_rows = [r for r in rows if "has_key_numbers" in r["score"]]
    def rate(rs, key):
        k = sum(bool(r["score"].get(key)) for r in rs); return {"n": len(rs), "k": k, "rate": round(k / max(1, len(rs)), 3), "ci95": wilson(k, len(rs))}
    # Deployment efficiency: TTFT and tokens/s on a fixed prompt
    from transformers import TextIteratorStreamer
    import threading
    prompt = render_prompt(tok, items[min(30, len(items) - 1)]["messages"]); ids = tok(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
    st = TextIteratorStreamer(tok, skip_prompt=True); t2 = time.time()
    th = threading.Thread(target=model.generate, kwargs=dict(**ids, max_new_tokens=128, do_sample=False, streamer=st, pad_token_id=tok.eos_token_id)); th.start()
    first = None; n_chunks = 0
    for _ in st:
        if first is None:
            first = time.time() - t2
        n_chunks += 1
    th.join()
    summary = {"label": a.label, "adapter": a.adapter, "evaluated_at": datetime.now(timezone.utc).isoformat(), "bench": str(BENCH.relative_to(REPO)), "items": len(rows),
               "overall": {"k": sum(r["score"]["correct"] for r in rows), "n": len(rows)}, "categories": cats,
               "structured_output_validity": rate(tool_rows, "schema_valid"), "tool_selection_accuracy": rate(tool_rows, "name_correct"), "tool_args_correct": rate(tool_rows, "args_correct"),
               "answers_fully_grounded": rate(ans_rows, "grounded"), "numerical_transcription": rate(num_rows, "has_key_numbers"),
               "efficiency": {"model_load_s": round(load_s, 1), "ttft_s": round(first or 0, 3), "decode_tokens_per_s": round(gen_tokens / max(gen_time, 1e-9), 1),
                              "peak_gpu_mem_gb": round(torch.cuda.max_memory_allocated() / 2**30, 2), "gpu": torch.cuda.get_device_name(0), "quantization": "4-bit NF4", "decoding": "greedy, batch 1"}}
    summary["overall"]["accuracy"] = round(summary["overall"]["k"] / summary["overall"]["n"], 3); summary["overall"]["ci95"] = wilson(summary["overall"]["k"], summary["overall"]["n"])
    (OUT_DIR / f"bench-{a.label}.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    with open(OUT_DIR / f"bench-{a.label}-outputs.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({k: summary[k] for k in ("overall", "structured_output_validity", "tool_selection_accuracy", "answers_fully_grounded", "numerical_transcription", "efficiency")}, indent=1))
    print(json.dumps({c: [v["k"], v["n"], v["accuracy"]] for c, v in cats.items()}))
    bridge.close()


if __name__ == "__main__":
    main()
