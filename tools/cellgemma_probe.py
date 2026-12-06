#!/usr/bin/env python3
"""P4-2 probe: measure what this machine can do with google/cellgemma-e4b.

Does **not** download the ~15.6 GB weight shards by default (no GPU / insufficient
RAM on typical Cloud Agent VMs). Measures Hub metadata, tokenizer load, and
tokenizes one Ray-shaped artistic prompt.

Optional env:
  CELLGEMMA_LOAD=1   Attempt full AutoModelForCausalLM load (needs torch + GPU/RAM).
  HF_TOKEN           Hugging Face token for Inference / higher rate limits.

Never prints token values.
"""

from __future__ import annotations

import argparse
import json
import os
import resource
import sys
import time
from pathlib import Path

MODEL_ID = "google/cellgemma-e4b"
REPO_ROOT = Path(__file__).resolve().parents[1]
GENES_PATH = REPO_ROOT / "src" / "genome" / "initial-inner.genes.txt"

PREAMBLE = (
    "Examine how the single-cell sample, captured in 'Source:', responds "
    "transcriptionally to the perturbation under the stated experimental "
    "conditions. You are given the dataset-wide average prediction in 'Mean "
    "Global prediction:' and you need to predict the residual from that mean "
    "to the true final expression."
)

# Glossary-safe artistic proxy (not a drug / medical claim). Ray maps Medium
# signals onto named perturbations; real ZeroGPU runs may later use a curated map.
ARTISTIC_PERTURBATION = (
    "Perturbation name: tectonic_edge\n"
    "Perturbation class: artistic_signal_proxy\n"
    "Intensity: 0.76"
)


def rss_mb() -> float:
    # Linux: ru_maxrss is kilobytes.
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0


def guest_ram_gb() -> float:
    page = os.sysconf("SC_PAGE_SIZE")
    pages = os.sysconf("SC_PHYS_PAGES")
    return page * pages / 1e9


def build_prompt(genes: list[str]) -> str:
    source = " ".join(genes)
    return (
        f"{PREAMBLE}\n\n{ARTISTIC_PERTURBATION}\n\n"
        f"Source: {source}\n\n"
        f"Mean Global prediction: {source}\n"
        "Target: "
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print a single JSON object to stdout",
    )
    args = parser.parse_args()
    report: dict = {
        "model_id": MODEL_ID,
        "cuda": False,
        "torch": None,
        "blocked_full_load": True,
        "block_reasons": [],
        "timings_sec": {},
        "memory_mb": {"rss_start": round(rss_mb(), 1)},
        "weights": {},
        "tokenizer": {},
        "prompt": {},
        "inference_api": {},
    }

    try:
        import torch  # type: ignore

        report["torch"] = getattr(torch, "__version__", "unknown")
        report["cuda"] = bool(torch.cuda.is_available())
    except Exception as exc:  # noqa: BLE001 — probe must stay soft
        report["torch"] = None
        report["block_reasons"].append(f"torch_missing:{type(exc).__name__}")

    if not report["cuda"]:
        report["block_reasons"].append("no_cuda")

    # --- Hub metadata (no weight download) ---
    t0 = time.perf_counter()
    from huggingface_hub import HfApi, hf_hub_download

    info = HfApi().model_info(MODEL_ID, files_metadata=True)
    total = 0
    shards = []
    for sib in info.siblings or []:
        size = sib.size or 0
        total += size
        if sib.rfilename.endswith(".safetensors") and "model-" in sib.rfilename:
            shards.append({"file": sib.rfilename, "bytes": size})
    report["timings_sec"]["model_info"] = round(time.perf_counter() - t0, 3)
    report["weights"] = {
        "total_bytes": total,
        "total_gb": round(total / 1e9, 2),
        "shards": shards,
        "gated": bool(getattr(info, "gated", False)),
    }
    report["guest_ram_gb"] = round(guest_ram_gb(), 2)
    if report["weights"]["total_gb"] > report["guest_ram_gb"] * 0.85:
        report["block_reasons"].append(
            f"weights_{report['weights']['total_gb']}GB_exceed_guest_ram_"
            f"{report['guest_ram_gb']}GB"
        )

    # --- Tokenizer ---
    t1 = time.perf_counter()
    tok_path = hf_hub_download(MODEL_ID, "tokenizer.json")
    report["timings_sec"]["tokenizer_download"] = round(time.perf_counter() - t1, 3)
    report["tokenizer"]["tokenizer_json_mb"] = round(
        os.path.getsize(tok_path) / 1e6, 1
    )

    t2 = time.perf_counter()
    from transformers import AutoTokenizer

    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    report["timings_sec"]["tokenizer_load"] = round(time.perf_counter() - t2, 3)
    report["tokenizer"]["vocab_size"] = len(tokenizer)
    report["memory_mb"]["rss_after_tokenizer"] = round(rss_mb(), 1)

    genes = GENES_PATH.read_text(encoding="utf-8").split()
    prompt = build_prompt(genes)
    wrapped = f"<bos><|turn>user\n{prompt}<turn|>\n<|turn>model\n"
    t3 = time.perf_counter()
    encoded = tokenizer(wrapped, add_special_tokens=False)
    report["timings_sec"]["tokenize"] = round(time.perf_counter() - t3, 3)
    report["prompt"] = {
        "gene_count": len(genes),
        "n_tokens": len(encoded["input_ids"]),
        "perturbation": "tectonic_edge (artistic_signal_proxy)",
        "sample_gene_ids": {
            g: tokenizer.convert_tokens_to_ids(g)
            for g in ("VIM", "COL1A1", "ACTB", "GAPDH")
            if g in genes or True
        },
    }

    # --- Optional Inference API (needs HF_TOKEN) ---
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    if token:
        import urllib.request

        url = (
            "https://router.huggingface.co/hf-inference/models/"
            f"{MODEL_ID}"
        )
        body = json.dumps(
            {
                "inputs": wrapped[:2000],
                "parameters": {"max_new_tokens": 32, "temperature": 0.7},
            }
        ).encode()
        req = urllib.request.Request(
            url,
            data=body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {token}",
            },
        )
        t4 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                raw = resp.read()[:800].decode("utf-8", errors="replace")
                report["inference_api"] = {
                    "ok": True,
                    "status": resp.status,
                    "sec": round(time.perf_counter() - t4, 3),
                    "body_prefix": raw,
                }
                report["blocked_full_load"] = False
        except Exception as exc:  # noqa: BLE001
            detail = ""
            if hasattr(exc, "read"):
                try:
                    detail = exc.read()[:400].decode("utf-8", errors="replace")
                except Exception:  # noqa: BLE001
                    detail = str(exc)
            report["inference_api"] = {
                "ok": False,
                "error": type(exc).__name__,
                "detail": detail[:400],
                "sec": round(time.perf_counter() - t4, 3),
            }
            report["block_reasons"].append("inference_api_failed")
    else:
        report["inference_api"] = {"ok": False, "error": "no_HF_TOKEN"}
        report["block_reasons"].append("no_HF_TOKEN_for_inference")

    # --- Optional full local load ---
    if os.environ.get("CELLGEMMA_LOAD") == "1":
        if report["torch"] is None:
            report["block_reasons"].append("CELLGEMMA_LOAD_requested_but_no_torch")
        else:
            import torch
            from transformers import AutoModelForCausalLM

            t5 = time.perf_counter()
            model = AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                device_map="auto",
                dtype=torch.bfloat16,
            ).eval()
            report["timings_sec"]["model_load"] = round(time.perf_counter() - t5, 3)
            report["memory_mb"]["rss_after_model"] = round(rss_mb(), 1)
            report["blocked_full_load"] = False
            report["model_device"] = str(getattr(model, "device", "unknown"))
    else:
        report["block_reasons"].append("CELLGEMMA_LOAD_not_set")

    report["memory_mb"]["rss_end"] = round(rss_mb(), 1)
    # Dedupe reasons while preserving order
    seen: set[str] = set()
    uniq = []
    for r in report["block_reasons"]:
        if r not in seen:
            seen.add(r)
            uniq.append(r)
    report["block_reasons"] = uniq

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(f"model: {MODEL_ID}")
        print(f"weights: {report['weights'].get('total_gb')} GB (not downloaded)")
        print(f"guest_ram_gb: {report['guest_ram_gb']}")
        print(f"cuda: {report['cuda']}  torch: {report['torch']}")
        print(f"timings_sec: {report['timings_sec']}")
        print(f"tokenizer vocab: {report['tokenizer'].get('vocab_size')}")
        print(f"prompt tokens: {report['prompt'].get('n_tokens')}")
        print(f"blocked_full_load: {report['blocked_full_load']}")
        print(f"block_reasons: {report['block_reasons']}")
        print(f"inference_api: {report['inference_api']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
