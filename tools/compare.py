#!/usr/bin/env python3
"""Compare rendered output against a reference image (metrics + side-by-side strip)."""

import argparse
import numpy as np
from PIL import Image, ImageDraw


def compute_metrics(ref: np.ndarray, gen: np.ndarray) -> dict:
    # Resize gen to ref if needed
    if ref.shape != gen.shape:
        gen_im = Image.fromarray(gen).resize((ref.shape[1], ref.shape[0]), Image.LANCZOS)
        gen = np.asarray(gen_im, dtype=np.float32)
    else:
        gen = gen.astype(np.float32)
    ref_f = ref.astype(np.float32)

    mae = float(np.mean(np.abs(ref_f - gen)))
    rmse = float(np.sqrt(np.mean((ref_f - gen) ** 2)))

    # Color histogram cosine similarity (16 bins per channel)
    h_ref = np.concatenate([np.histogram(ref_f[..., c], bins=16, range=(0, 256))[0] for c in range(3)]).astype(np.float64)
    h_gen = np.concatenate([np.histogram(gen[..., c], bins=16, range=(0, 256))[0] for c in range(3)]).astype(np.float64)
    hist_sim = float(np.dot(h_ref, h_gen) / (np.linalg.norm(h_ref) * np.linalg.norm(h_gen) + 1e-12))

    # Coarse spatial layout correlation (32x18 grid)
    ref_s = np.asarray(Image.fromarray(ref.astype(np.uint8)).resize((32, 18), Image.BILINEAR), dtype=np.float32)
    gen_s = np.asarray(Image.fromarray(gen.astype(np.uint8)).resize((32, 18), Image.BILINEAR), dtype=np.float32)
    r_flat = ref_s.reshape(-1) - ref_s.mean()
    g_flat = gen_s.reshape(-1) - gen_s.mean()
    layout_corr = float(np.dot(r_flat, g_flat) / (np.linalg.norm(r_flat) * np.linalg.norm(g_flat) + 1e-12))

    return {
        "mae": mae,
        "rmse": rmse,
        "hist_sim": hist_sim,
        "layout_corr": layout_corr,
        "ref_mean_rgb": ref_f.mean(axis=(0, 1)).round(1).tolist(),
        "gen_mean_rgb": gen.mean(axis=(0, 1)).round(1).tolist(),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", required=True)
    ap.add_argument("--gen", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    ref_im = Image.open(args.ref).convert("RGB")
    gen_im = Image.open(args.gen).convert("RGB")
    if gen_im.size != ref_im.size:
        gen_im = gen_im.resize(ref_im.size, Image.LANCZOS)

    ref_arr = np.asarray(ref_im)
    gen_arr = np.asarray(gen_im)
    m = compute_metrics(ref_arr, gen_arr)

    print("Metrics:")
    for k, v in m.items():
        print(f"  {k}: {v}")

    # Create vertical stacked comparison: Top = Reference, Bottom = Generated
    w, h = ref_im.size
    canvas = Image.new("RGB", (w, h * 2 + 6), (20, 20, 28))
    canvas.paste(ref_im, (0, 0))
    canvas.paste(gen_im, (0, h + 6))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([(6, 6), (130, 26)], fill=(0, 0, 0))
    draw.text((12, 10), "REFERENCE", fill=(255, 220, 180))
    draw.rectangle([(6, h + 12), (240, h + 32)], fill=(0, 0, 0))
    draw.text((12, h + 16), f"GENERATED (corr={m['layout_corr']:.3f}, hist={m['hist_sim']:.3f})", fill=(180, 255, 210))
    canvas.save(args.out)
    print(f"Saved comparison to {args.out}")


if __name__ == "__main__":
    main()
