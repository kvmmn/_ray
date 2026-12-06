#!/usr/bin/env python3
"""Call the CellGemma Ray ZeroGPU Space once and print timings (P4-3).

Env (never commit values):
  CELLGEMMA_SPACE   Space URL or id, e.g. https://huggingface.co/spaces/USER/cellgemma-ray
                    or USER/cellgemma-ray
  HF_TOKEN          Hugging Face token (required if the Space is private)

Optional:
  CELLGEMMA_GENES_FILE   default: src/genome/initial-inner.genes.txt
  CELLGEMMA_MAX_NEW_TOKENS  default 256
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
DEFAULT_GENES = REPO / "src" / "genome" / "initial-inner.genes.txt"

DEFAULT_PERTURBATION = (
    "Perturbation name: tectonic_edge\n"
    "Perturbation class: artistic_signal_proxy\n"
    "Intensity: 0.76"
)


def main() -> int:
    space = os.environ.get("CELLGEMMA_SPACE", "").strip()
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    if not space:
        print(
            "CELLGEMMA_SPACE is unset. Deploy spaces/cellgemma-ray/ then set "
            "CELLGEMMA_SPACE=https://huggingface.co/spaces/<user>/cellgemma-ray",
            file=sys.stderr,
        )
        return 2

    genes_path = Path(
        os.environ.get("CELLGEMMA_GENES_FILE", str(DEFAULT_GENES))
    )
    genes = " ".join(genes_path.read_text(encoding="utf-8").split())
    max_new = int(os.environ.get("CELLGEMMA_MAX_NEW_TOKENS", "256"))

    try:
        from gradio_client import Client
    except ImportError:
        print(
            "Install gradio_client: pip install gradio_client",
            file=sys.stderr,
        )
        return 2

    # Normalize URL → space id for Client
    space_id = space.rstrip("/")
    if "huggingface.co/spaces/" in space_id:
        space_id = space_id.split("huggingface.co/spaces/", 1)[1]

    print(f"space={space_id} genes={len(genes.split())} max_new_tokens={max_new}")
    t_connect = time.perf_counter()
    client = Client(space_id, token=token)
    connect_sec = time.perf_counter() - t_connect

    t0 = time.perf_counter()
    raw = client.predict(
        genes,
        DEFAULT_PERTURBATION,
        "",  # mean_global
        max_new,
        0.7,
        api_name="/respond",
    )
    wall = time.perf_counter() - t0

    if isinstance(raw, str):
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            payload = {"text": raw}
    else:
        payload = {"raw": raw}

    report = {
        "space": space_id,
        "connect_sec": round(connect_sec, 3),
        "client_wall_sec": round(wall, 3),
        "response": payload,
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if "error" not in payload else 1


if __name__ == "__main__":
    sys.exit(main())
