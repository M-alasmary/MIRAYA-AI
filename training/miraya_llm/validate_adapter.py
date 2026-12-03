"""Generate bilingual validation predictions from a restarted adapter runtime."""
import argparse
import json
import random
from collections import defaultdict
from pathlib import Path

from services.engine_client import EngineBridge
from services.inference.runtime import ModelRuntime
from .common import DATASET_DIR, load_jsonl, parse_tool_call
from .evaluate import arabic_ratio, nums


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--adapter", required=True, type=Path)
    args = parser.parse_args()
    groups = defaultdict(list)
    for row in load_jsonl(DATASET_DIR / "val.jsonl"):
        groups[row["language"], row["turn_type"], row["category"]].append(row)
    rng = random.Random(2026)
    runtime = ModelRuntime()
    runtime.load(str(args.adapter))
    if not runtime.health()["loaded"]:
        raise RuntimeError(runtime.last_error)
    bridge = EngineBridge()
    records = []
    try:
        for key in sorted(groups):
            r = rng.choice(groups[key])
            history, target = r["messages"][:-1], r["messages"][-1]
            output = runtime.generate(history, max_new_tokens=180)
            text = output["text"]
            call, error = parse_tool_call(text)
            rec = dict(id=r["id"], language=key[0], turn=key[1], category=key[2], output=text,
                       seconds=output["seconds"], target=target)
            if target.get("tool_calls"):
                gold = target["tool_calls"][0]["function"]
                rec.update(schema_valid=bool(call and not error and not bridge.validate_args(call["name"],call["arguments"])),
                           name_match=bool(call and call["name"] == gold["name"]), exact_call=call == gold)
            else:
                facts = set(nums(" ".join(m["content"] for m in history if m["role"] == "tool")))
                rec.update(unmatched_numeric_strings=sorted(set(nums(text)) - facts),
                           arabic_ratio=arabic_ratio(text) if key[0]=="ar" else None)
            records.append(rec)
            print(r["id"],flush=True)
    finally:
        bridge.close()
        (args.adapter.parent / "validation-predictions.json").write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding="utf8")


if __name__ == "__main__":
    main()
