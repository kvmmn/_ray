#!/usr/bin/env python3
"""Compile a semantic WorldManifest (or load a world.json) and render via ray-render."""

import argparse
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from manifest.compiler import compile_manifest_file  # noqa: E402

ENGINE_DIR = os.path.join(ROOT, "engine")
BIN = os.path.join(ENGINE_DIR, "bin", "ray-render")


def ensure_built(rebuild: bool = False):
    if rebuild or not os.path.exists(BIN):
        subprocess.run(["make", "-C", ENGINE_DIR], check=True)


def main():
    ap = argparse.ArgumentParser(description="Manifest and render a _ray procedural world to 2D PNG.")
    ap.add_argument("world", help="World name under worlds/<name>/ or path to manifest.json / world.json")
    ap.add_argument("-o", "--out", help="Output PNG path (defaults to renders/<world>.png)")
    ap.add_argument("--mode", default="sdf", choices=["sdf", "prism"])
    ap.add_argument("-w", "--width", type=int, default=0)
    ap.add_argument("--height", type=int, default=0)
    ap.add_argument("--ssaa", type=int, default=2, choices=[1, 2, 4])
    ap.add_argument("--shadow", type=int, default=2048)
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--rebuild", action="store_true")

    # Semantic LivingForces overrides (manifestation layer)
    ap.add_argument("--vitality", type=float, default=None, help="Override vitality [0..1]")
    ap.add_argument("--warmth", type=float, default=None, help="Override warmth [0..1]")
    ap.add_argument("--tension", type=float, default=None, help="Override tension [0..1]")
    ap.add_argument("--erosion", type=float, default=None, help="Override erosion [0..1]")
    ap.add_argument("--coherence", type=float, default=None, help="Override coherence [0..1]")
    args = ap.parse_args()

    force_overrides = {
        "vitality": args.vitality,
        "warmth": args.warmth,
        "tension": args.tension,
        "erosion": args.erosion,
        "coherence": args.coherence,
    }
    has_force_override = any(v is not None for v in force_overrides.values())

    # Resolve input: prefer manifest.json when world name is provided
    manifest_path = None
    scene_path = None
    world_slug = "world"

    if os.path.isfile(args.world):
        if os.path.basename(args.world) == "manifest.json":
            manifest_path = args.world
            world_slug = os.path.basename(os.path.dirname(os.path.abspath(args.world)))
        else:
            scene_path = args.world
            world_slug = os.path.basename(os.path.dirname(os.path.abspath(args.world)))
    else:
        world_dir = os.path.join(ROOT, "worlds", args.world)
        cand_manifest = os.path.join(world_dir, "manifest.json")
        cand_world = os.path.join(world_dir, "world.json")
        if os.path.isfile(cand_manifest):
            manifest_path = cand_manifest
            world_slug = args.world
        elif os.path.isfile(cand_world):
            scene_path = cand_world
            world_slug = args.world
        else:
            sys.exit(f"World not found: {args.world}")

    if manifest_path:
        if has_force_override:
            compiled_path = os.path.join(ROOT, "tmp", f"{world_slug}.manifested.world.json")
        else:
            compiled_path = os.path.join(os.path.dirname(manifest_path), "world.json")
        compiled = compile_manifest_file(
            manifest_path,
            compiled_path,
            force_overrides=force_overrides if has_force_override else None,
            seed_override=args.seed,
            width_override=args.width if args.width > 0 else None,
            height_override=args.height if args.height > 0 else None,
        )
        scene_path = compiled_path
        mf = compiled.get("_manifest", {})
        print(f"[manifest] Compiled '{mf.get('title', world_slug)}' -> {os.path.relpath(compiled_path, ROOT)}")
        print(f"[manifest] Active forces: {mf.get('activeForces')}")

    out_path = args.out or os.path.join(ROOT, "renders", f"{world_slug}.png")
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)

    ensure_built(args.rebuild)

    cmd = [
        BIN,
        "--mode", args.mode,
        "--scene", scene_path,
        "--out", out_path,
        "--ssaa", str(args.ssaa),
        "--shadow", str(args.shadow),
    ]
    if args.width > 0:
        cmd += ["--width", str(args.width)]
    if args.height > 0:
        cmd += ["--height", str(args.height)]
    if args.seed is not None:
        cmd += ["--seed", str(args.seed)]

    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    main()
