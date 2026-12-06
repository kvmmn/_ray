#!/usr/bin/env python3
"""Golden render test: re-render reference worlds and compare against their stored surface.png.

Thresholds are documented in docs/architecture/07-quality.md.
"""

import argparse
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

from compare import compute_metrics  # noqa: E402

GOLDEN_WORLDS = ["crimson-reef"]
MAX_MAE = 1.0
MIN_LAYOUT_CORR = 0.999
MIN_HIST_SIM = 0.999


def check(world: str, out_dir: str) -> bool:
    ref_path = os.path.join(ROOT, "worlds", world, "surface.png")
    gen_path = os.path.join(out_dir, f"{world}.png")
    subprocess.run(
        [sys.executable, os.path.join(ROOT, "tools", "render.py"), world, "-o", gen_path],
        check=True,
    )
    ref = np.asarray(Image.open(ref_path).convert("RGB"))
    gen = np.asarray(Image.open(gen_path).convert("RGB"))
    m = compute_metrics(ref, gen)
    ok = m["mae"] < MAX_MAE and m["layout_corr"] > MIN_LAYOUT_CORR and m["hist_sim"] > MIN_HIST_SIM
    status = "PASS" if ok else "FAIL"
    print(
        f"[golden] {status} {world}: mae={m['mae']:.4f} (<{MAX_MAE}) "
        f"layout_corr={m['layout_corr']:.6f} (>{MIN_LAYOUT_CORR}) "
        f"hist_sim={m['hist_sim']:.6f} (>{MIN_HIST_SIM})"
    )
    return ok


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default=None, help="Directory for rendered images (default: temp dir)")
    args = ap.parse_args()
    out_dir = args.out or tempfile.mkdtemp(prefix="ray-golden-")
    os.makedirs(out_dir, exist_ok=True)
    results = [check(w, out_dir) for w in GOLDEN_WORLDS]
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
