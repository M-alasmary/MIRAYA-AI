"""MIRAYA knowledge engine: hybrid BM25 + optional multilingual dense retrieval with citations. Retrieved text is untrusted data."""
from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
TOKEN = re.compile(r"[\w؀-ۿ]+", re.U)


def _tok(s: str) -> list[str]:
    return [t.lower() for t in TOKEN.findall(s)]


def _sanitize(text: str) -> str:
    # strip tool-call markup so retrieved documents can never inject executable tool calls
    return re.sub(r"</?tool_call>|</?tool_response>|<\|im_(start|end)\|>", "", text)


class KnowledgeBase:
    def __init__(self, dense_model: str | None = None):
        self.chunks = self._load()
        from rank_bm25 import BM25Okapi
        self.bm25 = BM25Okapi([_tok(c["title"] + " " + c["text"]) for c in self.chunks])
        self.encoder = self.emb = None
        if dense_model:
            try:
                from sentence_transformers import SentenceTransformer
                self.encoder = SentenceTransformer(dense_model, device="cpu")
                self.emb = self.encoder.encode(["passage: " + c["text"] for c in self.chunks], normalize_embeddings=True)
            except Exception:
                self.encoder = None  # BM25-only fallback; reported by stats()

    def _load(self) -> list[dict]:
        out = []
        for c in json.loads((REPO / "data/knowledge/corpus.json").read_text(encoding="utf-8")):
            out.append({"id": c["id"], "title": c["title"], "text": c["text"], "lang": c["lang"], "collection": c["collection"], "evidence_class": "AUTHORED_REFERENCE", "publisher": "MIRAYA team"})
        src = json.loads(next((REPO / "data/knowledge").glob("official-sources-*.json")).read_text(encoding="utf-8"))
        for s in src["sources"]:
            for i, f in enumerate(s.get("facts", [])):
                out.append({"id": f"{s['id']}-{i + 1}", "title": s["title"], "text": f, "lang": "en", "collection": "official", "publisher": s["publisher"], "url": s["url"], "evidence_class": "EXTERNAL_CONTEXT", "retrieved": src["retrievalDate"]})
        for md in sorted((REPO / "docs").glob("*.md")):
            for sec in re.split(r"\n(?=## )", md.read_text(encoding="utf-8")):
                body = sec.strip()
                if len(body) > 80:
                    title = body.splitlines()[0].lstrip("# ").strip()
                    out.append({"id": f"DOC-{md.stem}-{len(out)}", "title": title, "text": body[:1200], "lang": "en", "collection": "miraya_docs", "publisher": "MIRAYA documentation", "evidence_class": "INTERNAL_DOCUMENTATION"})
        # Normalized official statistical extracts are read-only and carry row-level
        # provenance. Never promote unsupported interpretations to official facts.
        import csv
        manifest_path = REPO / "data/saudi-open-data/manifests/dataset_manifest.json"
        if manifest_path.exists():
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            for dataset in manifest.get("datasets", []):
                csv_path = REPO / "data/saudi-open-data/processed" / dataset["normalized_file"]
                if not csv_path.exists():
                    continue
                with csv_path.open(encoding="utf-8-sig", newline="") as fh:
                    for rownum, row in enumerate(csv.DictReader(fh), start=1):
                        # Each individual published measure is searchable and cites
                        # its source, period, unit and population denominator.
                        text = "; ".join(f"{k}: {v}" for k, v in row.items() if v not in (None, ""))
                        out.append({"id": f"{dataset['id']}-R{rownum:04d}", "title": dataset["title"], "text": text,
                                    "lang": dataset.get("language", "en"), "collection": "saudi_open_data",
                                    "publisher": dataset["publisher"], "url": dataset["source_url"],
                                    "evidence_class": "OFFICIAL_STATISTICAL_EXTRACT",
                                    "dataset_id": dataset["id"], "reporting_period": dataset.get("reporting_period"),
                                    "license": dataset.get("license"), "row": rownum})
        for c in out:
            c["text"] = _sanitize(c["text"])
        return out

    def search(self, query: str, top_k: int = 3) -> list[dict]:
        q = _tok(query)
        bm = self.bm25.get_scores(q)
        registry_request = bool(re.search(r"\b(official source|official sources|source registry|ITU|GSMA|SDAIA|Vision 2030)\b", query, re.I))
        official_request = registry_request or bool(re.search(r"\b(official|cite|citation|citations|CST|GASTAT|Saudi data|Saudi statistics)\b|(?:\u0627\u0644\u0645\u0635\u062f\u0631|\u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u0633\u0639\u0648\u062f\u064a\u0629|\u0647\u062c\u0629|\u062d\u0627\u062c)", query, re.I))
        explicit_source = re.search(r"\bSRC-[A-Z0-9-]+\b", query, re.I)
        allowed = [i for i, c in enumerate(self.chunks)
                   if (not official_request or c["collection"] in (("official",) if registry_request else ("official", "saudi_open_data")))
                   and (not explicit_source or c["id"].upper().startswith(explicit_source.group(0).upper() + "-"))]
        rank_bm = sorted(allowed, key=lambda i: -bm[i])
        fused = {i: 1 / (60 + r) for r, i in enumerate(rank_bm[:50])}
        if self.encoder is not None:
            import numpy as np
            qv = self.encoder.encode(["query: " + query], normalize_embeddings=True)[0]
            sims = np.asarray(self.emb) @ qv
            dense_rank = [int(i) for i in np.argsort(-sims) if int(i) in set(allowed)][:50]
            for r, i in enumerate(dense_rank):
                fused[int(i)] = fused.get(int(i), 0) + 1 / (60 + r)
        best = sorted(fused, key=lambda i: -fused[i])[:top_k]
        return [dict(self.chunks[i], score=round(fused[i], 5)) for i in best]

    def stats(self) -> dict:
        cols: dict = {}
        for c in self.chunks:
            cols[c["collection"]] = cols.get(c["collection"], 0) + 1
        return {"chunks": len(self.chunks), "collections": cols, "dense": self.encoder is not None}
