#!/usr/bin/env python3
"""Ray CellGemma Kaggle fallback kernel (P4-5).

Default path: CPU stub that emits a ranked +/-GENE line (proves push/run).
Optional GPU path: set RAY_KAGGLE_LOAD_CELLGEMMA=1 to attempt loading
google/cellgemma-e4b (needs GPU quota + transformers/torch on the kernel image).

Outputs (Kaggle working directory):
  cellgemma_output.txt   ranked residual DEGs (+GENE / -GENE)
  run_meta.json          which path ran, timestamps (no secrets)
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path

OUT_DIR = Path("/kaggle/working") if Path("/kaggle/working").exists() else Path(".")
TEXT_OUT = OUT_DIR / "cellgemma_output.txt"
META_OUT = OUT_DIR / "run_meta.json"

# Small artistic Source list (subset of Ray's initial inner strand) for stub prompts.
DEFAULT_GENES = [
    "VIM",
    "THY1",
    "COL1A1",
    "ACTB",
    "GAPDH",
    "TP53",
    "HSPA1A",
    "FN1",
]


def stub_predict(genes: list[str], perturbation: str) -> str:
    """Deterministic fake residual DEGs — not a model call."""
    # Mix signs from perturbation length + gene index so output isn't constant noise.
    seed = sum(ord(c) for c in perturbation) + len(genes)
    tokens: list[str] = []
    for i, g in enumerate(genes[:12]):
        sign = "+" if ((seed + i) % 2 == 0) else "-"
        tokens.append(f"{sign}{g}")
    return " ".join(tokens)


def try_cellgemma_predict(genes: list[str], perturbation: str) -> tuple[str, str]:
    """Attempt real CellGemma generate. Returns (text, path_label)."""
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    model_id = "google/cellgemma-e4b"
    preamble = (
        "Examine how the single-cell sample, captured in 'Source:', responds "
        "transcriptionally to the perturbation under the stated experimental "
        "conditions. You are given the dataset-wide average prediction in 'Mean "
        "Global prediction:' and you need to predict the residual from that mean "
        "to the true final expression."
    )
    source = " ".join(genes)
    prompt = (
        f"{preamble}\n\n{perturbation}\n\n"
        f"Source: {source}\n\n"
        f"Mean Global prediction: {source}\n"
        "Target: "
    )
    wrapped = f"<bos><|turn>user\n{prompt}<turn|>\n<|turn>model\n"

    tokenizer = AutoTokenizer.from_pretrained(model_id)
    model = AutoModelForCausalLM.from_pretrained(
        model_id,
        torch_dtype=torch.bfloat16,
        device_map="auto",
    ).eval()
    inputs = tokenizer(wrapped, return_tensors="pt", add_special_tokens=False)
    inputs = {k: v.to(model.device) for k, v in inputs.items()}
    eot_id = tokenizer.convert_tokens_to_ids("<turn|>")
    with torch.no_grad():
        outputs = model.generate(
            **inputs,
            max_new_tokens=64,
            do_sample=True,
            temperature=0.7,
            pad_token_id=tokenizer.pad_token_id,
            eos_token_id=[tokenizer.eos_token_id, eot_id],
        )
    text = tokenizer.decode(
        outputs[0, inputs["input_ids"].shape[1] :],
        skip_special_tokens=True,
    ).strip()
    return text, "gpu_cellgemma"


def main() -> None:
    t0 = time.perf_counter()
    genes = list(DEFAULT_GENES)
    perturbation = (
        "Perturbation name: tectonic_edge\n"
        "Perturbation class: artistic_signal_proxy\n"
        "Intensity: 0.76"
    )
    want_gpu = os.environ.get("RAY_KAGGLE_LOAD_CELLGEMMA", "").strip() == "1"
    path = "cpu_stub"
    error: str | None = None
    text: str

    if want_gpu:
        try:
            text, path = try_cellgemma_predict(genes, perturbation)
        except Exception as exc:  # noqa: BLE001 — kernel must still finish
            error = f"{type(exc).__name__}: {exc}"
            text = stub_predict(genes, perturbation)
            path = "cpu_stub_after_gpu_fail"
    else:
        text = stub_predict(genes, perturbation)

    TEXT_OUT.write_text(text + "\n", encoding="utf-8")
    meta = {
        "path": path,
        "want_gpu": want_gpu,
        "error": error,
        "wall_sec": round(time.perf_counter() - t0, 3),
        "utc": datetime.now(timezone.utc).isoformat(),
        "output_file": str(TEXT_OUT.name),
        "gene_count": len(genes),
    }
    META_OUT.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False))
    print("OUTPUT:", text[:200])


if __name__ == "__main__":
    main()
