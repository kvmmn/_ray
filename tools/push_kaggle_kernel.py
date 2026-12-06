#!/usr/bin/env python3
"""Push the Ray CellGemma fallback kernel to Kaggle (P4-5).

Env (never commit values):
  KAGGLE_USERNAME
  KAGGLE_KEY

Optional:
  KAGGLE_KERNEL_DIR   default: kaggle/ray-cellgemma-fallback
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
DEFAULT_DIR = REPO / "kaggle" / "ray-cellgemma-fallback"


def main() -> int:
    user = os.environ.get("KAGGLE_USERNAME", "").strip()
    key = os.environ.get("KAGGLE_KEY", "").strip()
    if not user or not key:
        print(
            "KAGGLE_USERNAME and KAGGLE_KEY must be set (Cursor/GitHub secrets).",
            file=sys.stderr,
        )
        return 2

    src = Path(os.environ.get("KAGGLE_KERNEL_DIR", str(DEFAULT_DIR)))
    if not (src / "kernel-metadata.json").is_file():
        print(f"Missing kernel-metadata.json in {src}", file=sys.stderr)
        return 2

    try:
        from kaggle.api.kaggle_api_extended import KaggleApi
    except ImportError:
        print("Install kaggle: pip install kaggle", file=sys.stderr)
        return 2

    with tempfile.TemporaryDirectory(prefix="ray-kaggle-") as tmp:
        home = Path(tmp)
        kaggle_dir = home / ".kaggle"
        kaggle_dir.mkdir(mode=0o700)
        cred_path = kaggle_dir / "kaggle.json"
        cred_path.write_text(
            json.dumps({"username": user, "key": key}),
            encoding="utf-8",
        )
        cred_path.chmod(0o600)

        work = home / "kernel"
        shutil.copytree(src, work)
        meta_path = work / "kernel-metadata.json"
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        meta["id"] = f"{user}/ray-cellgemma-fallback"
        meta["title"] = "ray-cellgemma-fallback"
        meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

        # Point Kaggle SDK at temp credentials without leaking them.
        prev_home = os.environ.get("HOME")
        os.environ["HOME"] = str(home)
        try:
            api = KaggleApi()
            api.authenticate()
            # Smoke auth: list own kernels (empty list is fine; 401 is not).
            api.kernels_list(user=user, page_size=1)
            result = api.kernels_push(str(work))
        except Exception as exc:  # noqa: BLE001
            # Never print credential material — message only.
            print(f"kaggle push failed: {type(exc).__name__}: {exc}", file=sys.stderr)
            return 1
        finally:
            if prev_home is None:
                os.environ.pop("HOME", None)
            else:
                os.environ["HOME"] = prev_home

        # Result object varies by SDK version; print a safe summary.
        ref = getattr(result, "ref", None) or getattr(result, "url", None) or str(result)
        print(f"pushed: {ref}")
        try:
            status = api.kernels_status(f"{user}/ray-cellgemma-fallback")
            print(f"status: {status}")
        except Exception as exc:  # noqa: BLE001
            print(f"status_poll_failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 0


if __name__ == "__main__":
    sys.exit(main())
