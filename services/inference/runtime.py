"""MIRAYA-LLM local inference runtime (Transformers + bitsandbytes 4-bit + PEFT adapter). Localhost-only, no API keys."""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path

from training.miraya_llm.common import BASE_MODEL_DIR, BASE_MODEL_ID, REPO, render_prompt

REGISTRY = REPO / "models" / "registry" / "models.json"
MAX_CONTEXT_TOKENS = 7000
LIMITS = {"max_new_tokens": (16, 1024), "temperature": (0.0, 1.5), "top_p": (0.1, 1.0)}


def active_adapter() -> tuple[str | None, str]:
    """Active model version from the registry (falls back to the base model when no approved adapter exists)."""
    override = os.environ.get("MIRAYA_ADAPTER")
    if override:
        return override, "env:MIRAYA_ADAPTER"
    if REGISTRY.exists():
        reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
        act = next((m for m in reg.get("models", []) if m.get("id") == reg.get("active")), None)
        if act and act.get("adapter_path"):
            p = Path(act["adapter_path"])
            return str(p if p.is_absolute() else REPO / p), act["id"]
    return None, "base"


class Cancelled(Exception):
    pass


class ModelRuntime:
    def __init__(self):
        self.model = self.tok = None
        self.lock = threading.Lock()          # one generation at a time on the single GPU
        self.loading = False
        self.info: dict = {"loaded": False}
        self.last_error: str | None = None

    def load(self, adapter: str | None = None, model_id: str | None = None):
        if self.model is not None or self.loading:
            return
        self.loading = True
        try:
            import torch
            from training.miraya_llm.common import load_model
            if adapter is None and model_id is None:
                adapter, model_id = active_adapter()
            t0 = time.time()
            self.model, self.tok = load_model(adapter)
            self.info = {"loaded": True, "base_model": BASE_MODEL_ID, "base_path": str(BASE_MODEL_DIR), "adapter": adapter, "model_version": model_id or ("base" if not adapter else adapter),
                         "load_seconds": round(time.time() - t0, 1), "quantization": "4-bit NF4 (bitsandbytes)", "device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu",
                         "gpu_mem_allocated_gb": round(torch.cuda.memory_allocated() / 2**30, 2) if torch.cuda.is_available() else None}
        except Exception as e:  # surfaced via /health
            self.last_error = f"{type(e).__name__}: {e}"
            self.info = {"loaded": False, "error": self.last_error}
        finally:
            self.loading = False

    def unload(self):
        import gc
        import torch
        with self.lock:
            self.model = self.tok = None
            self.info = {"loaded": False}
            gc.collect(); torch.cuda.empty_cache()

    def health(self) -> dict:
        return {**self.info, "loading": self.loading, "busy": self.lock.locked(), "last_error": self.last_error}

    @staticmethod
    def clamp_params(p: dict) -> dict:
        out = {}
        for k, (lo, hi) in LIMITS.items():
            if k in p and p[k] is not None:
                v = float(p[k])
                if not lo <= v <= hi:
                    raise ValueError(f"{k} must be between {lo} and {hi}")
                out[k] = int(v) if k == "max_new_tokens" else v
        return out

    def fit_context(self, messages: list[dict]) -> list[dict]:
        """Context management: keep the system prompt and drop the oldest turns until the prompt fits the budget."""
        msgs = list(messages)
        while len(self.tok(render_prompt(self.tok, msgs), add_special_tokens=False)["input_ids"]) > MAX_CONTEXT_TOKENS and len(msgs) > 3:
            # drop the oldest non-system message; never split an assistant tool call from its tool result
            drop = 2 if msgs[1].get("role") == "assistant" and msgs[1].get("tool_calls") else 1
            del msgs[1:1 + drop]
        return msgs

    def generate(self, messages: list[dict], *, max_new_tokens: int = 512, temperature: float = 0.0, top_p: float = 1.0, on_token=None, cancel: threading.Event | None = None) -> dict:
        if self.model is None:
            raise RuntimeError("MIRAYA-LLM is not loaded")
        import torch
        from transformers import StoppingCriteria, StoppingCriteriaList, TextIteratorStreamer

        class StopOnCancel(StoppingCriteria):
            def __call__(self, input_ids, scores, **kw):
                return bool(cancel and cancel.is_set())

        with self.lock:
            msgs = self.fit_context(messages)
            prompt = render_prompt(self.tok, msgs)
            ids = self.tok(prompt, return_tensors="pt", add_special_tokens=False).to(self.model.device)
            streamer = TextIteratorStreamer(self.tok, skip_prompt=True, skip_special_tokens=True)
            kw = dict(**ids, max_new_tokens=max_new_tokens, streamer=streamer, pad_token_id=self.tok.eos_token_id, stopping_criteria=StoppingCriteriaList([StopOnCancel()]))
            kw.update(dict(do_sample=True, temperature=temperature, top_p=top_p) if temperature > 0 else dict(do_sample=False, temperature=None, top_p=None, top_k=None))
            err: list = []

            def run():
                try:
                    with torch.no_grad():
                        self.model.generate(**kw)
                except Exception as e:
                    err.append(e)
                    streamer.end()
            t0 = time.time(); th = threading.Thread(target=run, daemon=True); th.start()
            text, ttft = "", None
            for chunk in streamer:
                if ttft is None:
                    ttft = time.time() - t0
                text += chunk
                if on_token:
                    on_token(chunk)
            th.join()
            if err:
                raise err[0]
            n_new = len(self.tok(text, add_special_tokens=False)["input_ids"])
            dt = time.time() - t0
            if cancel and cancel.is_set():
                raise Cancelled()
            return {"text": text, "prompt_tokens": int(ids["input_ids"].shape[1]), "new_tokens": n_new, "ttft_s": round(ttft or dt, 3), "seconds": round(dt, 2), "tokens_per_s": round(n_new / max(dt, 1e-6), 1)}


RUNTIME = ModelRuntime()
