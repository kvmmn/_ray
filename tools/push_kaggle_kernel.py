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
import subprocess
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

    # Write credentials only under a temp HOME so we never commit them.
    with tempfile.TemporaryDirectory(prefix="ray-kaggle-") as tmp:
        home = Path(tmp)
        kaggle_dir = home / ".kaggle"
        kaggle_dir.mkdir(mode=0o700)
        cred = {"username": user, "key": key}
        cred_path = kaggle_dir / "kaggle.json"
        cred_path.write_text(json.dumps(cred), encoding="utf-8")
        cred_path.chmod(0o600)

        work = home / "kernel"
        shutil.copytree(src, work)
        meta_path = work / "kernel-metadata.json"
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        meta["id"] = f"{user}/ray-cellgemma-fallback"
        meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

        env = os.environ.copy()
        env["HOME"] = str(home)
        # Prefer `kaggle` CLI if installed.
        cmd = ["kaggle", "kernels", "push", "-p", str(work)]
        try:
            proc = subprocess.run(
                cmd,
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
        except FileNotFoundError:
            print(
                "kaggle CLI not found. pip install kaggle then re-run.",
                file=sys.stderr,
            )
            return 2

        # Never echo credentials; stdout/stderr from kaggle may include URLs only.
        sys.stdout.write(proc.stdout)
        sys.stderr.write(proc.stderr)
        if proc.returncode != 0:
            return proc.returncode

        status = subprocess.run(
            ["kaggle", "kernels", "status", f"{user}/ray-cellgemma-fallback"],
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        sys.stdout.write(status.stdout)
        sys.stderr.write(status.stderr)
        return status.returncode


if __name__ == "__main__":
    sys.exit(main())
