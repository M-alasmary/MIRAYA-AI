"""MIRAYA-LLM shared utilities: paths, model loading, official chat-template rendering, loss masking, tool-call parsing."""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

# Never fetch executable kernels from the Hub at load time (security; Triton is also unavailable on native Windows).
os.environ.setdefault("USE_HUB_KERNELS", "NO")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

REPO = Path(__file__).resolve().parents[2]
MIRAYA_HOME = Path(os.environ.get("MIRAYA_HOME", Path.home() / ".miraya"))
BASE_MODEL_DIR = Path(os.environ.get("MIRAYA_BASE_MODEL", MIRAYA_HOME / "models" / "Qwen3-4B"))
BASE_MODEL_ID = "Qwen/Qwen3-4B"
DATASET_DIR = REPO / "training" / "datasets" / "mtid-v1"
RUNS_DIR = MIRAYA_HOME / "runs"  # checkpoints live outside the repo (large, git-ignored)
MODELS_DIR = REPO / "models" / "miraya-llm"
TOOL_CALL_RE = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)


def load_jsonl(path: Path, limit: int | None = None) -> list[dict]:
    out = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                out.append(json.loads(line))
                if limit and len(out) >= limit:
                    break
    return out


def to_template_messages(messages: list[dict]) -> list[dict]:
    """Convert MTID messages to the HF chat format expected by the Qwen3 template (tool_calls / role=tool)."""
    out = []
    for m in messages:
        if m["role"] == "assistant" and m.get("tool_calls"):
            out.append({"role": "assistant", "content": m.get("content") or "", "tool_calls": [
                {"type": "function", "function": {"name": tc["function"]["name"], "arguments": tc["function"]["arguments"]}} for tc in m["tool_calls"]]})
        elif m["role"] == "tool":
            out.append({"role": "tool", "content": m["content"]})
        else:
            out.append({"role": m["role"], "content": m["content"]})
    return out


def render_prompt(tok, messages: list[dict]) -> str:
    """Prompt exactly as used at inference: history + generation prompt, thinking disabled."""
    return tok.apply_chat_template(to_template_messages(messages), tokenize=False, add_generation_prompt=True, enable_thinking=False)


def render_target(tok, messages: list[dict]) -> str:
    """Body of the final assistant turn as rendered by the official template (without any <think> block), ending with <|im_end|>."""
    full = tok.apply_chat_template(to_template_messages(messages), tokenize=False, enable_thinking=False)
    start = full.rfind("<|im_start|>assistant\n")
    body = full[start + len("<|im_start|>assistant\n"):]
    body = re.sub(r"^<think>.*?</think>\s*", "", body, flags=re.S)
    if not body.rstrip().endswith("<|im_end|>"):
        raise ValueError("unexpected template rendering")
    return body.rstrip() + "\n"


def encode_sample(tok, messages: list[dict], max_len: int) -> dict | None:
    """input_ids/labels with loss only on the final assistant turn. Returns None if longer than max_len."""
    prompt = render_prompt(tok, messages[:-1])
    target = render_target(tok, messages)
    p_ids = tok(prompt, add_special_tokens=False)["input_ids"]
    t_ids = tok(target, add_special_tokens=False)["input_ids"]
    ids = p_ids + t_ids
    if len(ids) > max_len:
        return None
    return {"input_ids": ids, "labels": [-100] * len(p_ids) + t_ids, "n_target": len(t_ids)}


def parse_tool_call(text: str) -> tuple[dict | None, str | None]:
    """Return (call, error). call = {'name','arguments'}; error describes malformed output."""
    m = TOOL_CALL_RE.search(text)
    if not m:
        return None, None if "<tool_call>" not in text else "unterminated or malformed <tool_call>"
    try:
        obj = json.loads(m.group(1))
    except json.JSONDecodeError as e:
        return None, f"invalid JSON in tool call: {e.msg}"
    if not isinstance(obj, dict) or not isinstance(obj.get("name"), str) or not isinstance(obj.get("arguments", {}), dict):
        return None, "tool call must be {name: str, arguments: object}"
    return {"name": obj["name"], "arguments": obj.get("arguments", {})}, None


def load_model(adapter: str | Path | None = None, four_bit: bool = True, device_map="cuda:0"):
    """Load Qwen3-4B (4-bit NF4 + double quant, bf16 compute) and optionally a MIRAYA LoRA adapter."""
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    tok = AutoTokenizer.from_pretrained(BASE_MODEL_DIR)
    qcfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16) if four_bit else None
    model = AutoModelForCausalLM.from_pretrained(BASE_MODEL_DIR, quantization_config=qcfg, dtype=torch.bfloat16, device_map=device_map, low_cpu_mem_usage=True)
    if adapter:
        from peft import PeftModel
        model = PeftModel.from_pretrained(model, str(adapter))
    model.eval()
    return model, tok
