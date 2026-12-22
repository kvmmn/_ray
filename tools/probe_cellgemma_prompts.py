#!/usr/bin/env python3
"""Compare CellGemma Stage-1 responses on artistic vs. bio-grounded prompts (R0-1).

Runs 4 controlled calls against the ZeroGPU Space (4 x 60s reservation = 240s,
inside the 300s/day free ZeroGPU quota) using Python stdlib HTTP/SSE (no extra
dependencies required) and compares:
  - valid HGNC gene counts and up/down shifts
  - old marker-list bridge coverage vs. new pathway-family bridge coverage
  - pairwise Jaccard / sign-agreement divergence within artistic vs. bio pairs

Usage:
  # Offline verification against the saved Stage-1 fixture:
  python3 tools/probe_cellgemma_prompts.py --dry-run

  # Live comparison (requires HF_TOKEN for private kvmmn/CELLGEMMA_SPACE):
  HF_TOKEN=... python3 tools/probe_cellgemma_prompts.py \
    --out-json tmp/cellgemma-prompt-probe.json \
    --out-md docs/notes/cellgemma-prompt-probe.md
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parents[1]
DEFAULT_SPACE = "kvmmn/CELLGEMMA_SPACE"
DEFAULT_GENES_FILE = REPO / "src" / "genome" / "initial-inner.genes.txt"
DEFAULT_VOCAB_FILE = REPO / "src" / "genome" / "vocab.genes.txt"
DEFAULT_FIXTURE_FILE = REPO / "src" / "engines" / "fixtures" / "stage1-sample.txt"

GENE_TOKEN_RE = re.compile(r"^[A-Z][A-Z0-9-]*$")

# Controlled 2x2 prompt experiment (artistic proxies vs. biological perturbations)
PROBE_CASES: list[dict[str, str]] = [
    {
        "id": "artistic_edge",
        "group": "artistic",
        "signal": "sharp_edge",
        "perturbation": (
            "Perturbation name: tectonic_edge\n"
            "Perturbation class: artistic_signal_proxy\n"
            "Intensity: 0.76"
        ),
    },
    {
        "id": "artistic_calm",
        "group": "artistic",
        "signal": "calm_region",
        "perturbation": (
            "Perturbation name: coherent_pool\n"
            "Perturbation class: artistic_signal_proxy\n"
            "Intensity: 0.65"
        ),
    },
    {
        "id": "bio_stress_tnf",
        "group": "bio",
        "signal": "sharp_edge",
        "perturbation": (
            "Perturbation name: TNF\n"
            "Perturbation class: cytokine\n"
            "Intensity: 0.76"
        ),
    },
    {
        "id": "bio_trophic_fgf2",
        "group": "bio",
        "signal": "calm_region",
        "perturbation": (
            "Perturbation name: FGF2\n"
            "Perturbation class: cytokine\n"
            "Intensity: 0.65"
        ),
    },
]

# Legacy curated markers from src/genome/bridge.ts (P2-4)
OLD_BRIDGE_MARKERS: dict[str, set[str]] = {
    "proliferation": {
        "MYC", "CCND1", "CDK4", "CDK6", "E2F1", "PCNA", "MKI67", "TOP2A",
        "EGFR", "ERBB2", "MET", "PDGFB", "PDGFC", "FGF2", "IGF1", "YAP1", "WWTR1",
    },
    "stress": {
        "HIF1A", "EPAS1", "NFE2L2", "HMOX1", "NQO1", "JUN", "JUNB", "FOS",
        "ATF3", "ATF4", "DDIT3", "XBP1", "TNF", "IL6", "NFKB1", "RELA",
        "SERPINE1", "HSPA5",
    },
    "motility": {
        "MMP2", "MMP14", "PLAU", "PLAUR", "CXCL12", "CXCR4", "CCL2", "AXL",
        "ITGB1", "ITGA5", "ITGAV", "CD44", "ACTA2", "VIM", "FN1", "SRC",
    },
    "metabolism": {
        "GAPDH", "ACTB", "LDHA", "PKM", "ALDOA", "ENO1", "PGK1", "ATP5F1A",
        "ATP5F1B", "COX4I1", "MDH1", "IDH1", "SOD1", "SOD2", "TXN", "P4HB", "HSPA8",
    },
    "apoptosis": {
        "TP53", "BAX", "BAK1", "CASP3", "CASP9", "FAS", "TNFRSF1A", "BCL2",
        "BCL2L1", "XIAP", "BIRC5", "MDM2", "CDKN1A", "CDKN2A",
    },
    "differentiation": {
        "TGFB1", "TGFB2", "SMAD2", "SMAD3", "SMAD4", "BMP4", "NOTCH2", "JAG1",
        "HES1", "CTNNB1", "WNT5A", "CDH2", "CDH11", "COL1A1", "ACTA2", "TAGLN",
        "THY1", "PDGFRA",
    },
}

# Proposed R0 pathway-family patterns covering real CellGemma DEG outputs
NEW_BRIDGE_PATTERNS: dict[str, re.Pattern[str]] = {
    "proliferation": re.compile(
        r"^(RPL|RPS|EIF|CDK|CCN|MCM|PCNA|MKI67|TOP2A|MYC|E2F|AURK|BUB|CDC|PLK|EGFR|ERBB2|MET|PDGF|FGF|IGF1|YAP1|WWTR1)"
    ),
    "stress": re.compile(
        r"^(HSP|DNAJ|MT1|MT2A|ATF|DDIT|XBP1|FOS|JUN|NFKB|RELA|HIF1A|EPAS1|NFE2L2|HMOX|NQO1|SOD|GPX|TXN|PRDX|GADD45|ISG|IFIT|IFI|MX1|STAT1|TNF|IL6|CCL|CXCL|SERPINE1)"
    ),
    "motility": re.compile(
        r"^(ACTB|ACTG|ACTA|MYH|MYL|TUB|TMSB|ARPC|CFL|PFN|VIM|FN1|ITG|MMP|PLAU|CD44|RHO|RAC|CDC42|ROCK|SRC|PTK2|AXL|CXCR4)"
    ),
    "metabolism": re.compile(
        r"^(MT-|NDUF|COX|ATP5|UQCR|SDH|GAPDH|LDHA|PKM|ALDO|ENO|PGK|HK|PFK|IDH|MDH|CS$|OGDH|SLC2A|P4HB)"
    ),
    "apoptosis": re.compile(
        r"^(CASP|BAX|BAK|BID|BBC3|PMAIP1|TP53|FAS|TNFRSF|BCL2|MCL1|XIAP|BIRC|MDM2|CDKN1A|CDKN2A|APAF1|CYCS|AIFM)"
    ),
    "differentiation": re.compile(
        r"^(COL|LAMA|LAMB|LAMC|FBN|ELN|LOX|TGFB|SMAD|BMP|WNT|NOTCH|JAG|HES|CDH|CTNNB|TAGLN|THY1|PDGFRA|POSTN|DCN|LUM|SPARC|BGN)"
    ),
}


def normalize_space_id(raw: str) -> str:
    s = raw.strip().rstrip("/")
    marker = "huggingface.co/spaces/"
    if marker in s:
        s = s.split(marker, 1)[1]
    return s


def space_to_gradio_host(space_id: str) -> str:
    host = normalize_space_id(space_id).lower().replace("_", "-").replace("/", "-")
    return f"https://{host}.hf.space"


def parse_sse_complete(body: str) -> str:
    event = ""
    for line in body.splitlines():
        if line.startswith("event:"):
            event = line[6:].strip()
            continue
        if line.startswith("data:") and event in ("complete", ""):
            raw = line[5:].strip()
            if not raw or raw == "null":
                continue
            try:
                parsed = json.loads(raw)
            except json.JSONDecodeError:
                return raw
            if isinstance(parsed, list) and parsed:
                return parsed[0] if isinstance(parsed[0], str) else json.dumps(parsed[0])
            return parsed if isinstance(parsed, str) else json.dumps(parsed)
    raise RuntimeError(f"Gradio SSE missing complete payload: {body[:200]}")


def call_space_once(
    host: str,
    token: str | None,
    genes: str,
    perturbation: str,
    max_new_tokens: int,
    temperature: float,
    timeout_sec: int,
) -> tuple[dict[str, Any], float]:
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    payload = json.dumps({
        "data": [genes, perturbation, "", max_new_tokens, temperature]
    }).encode("utf-8")

    t0 = time.perf_counter()
    req = urllib.request.Request(
        f"{host}/gradio_api/call/respond",
        data=payload,
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
        start_json = json.loads(resp.read().decode("utf-8"))

    event_id = start_json.get("event_id")
    if not event_id:
        raise RuntimeError(f"Missing event_id in response: {start_json}")

    poll_req = urllib.request.Request(
        f"{host}/gradio_api/call/respond/{event_id}",
        headers=headers,
        method="GET",
    )
    with urllib.request.urlopen(poll_req, timeout=timeout_sec) as resp:
        sse_body = resp.read().decode("utf-8")
    wall = time.perf_counter() - t0

    raw_text = parse_sse_complete(sse_body)
    try:
        data = json.loads(raw_text)
        if not isinstance(data, dict):
            data = {"text": str(data)}
    except json.JSONDecodeError:
        data = {"text": raw_text}
    return data, round(wall, 3)


def parse_shifts(text: str, vocab: set[str]) -> list[dict[str, Any]]:
    shifts: list[dict[str, Any]] = []
    seen: set[str] = set()
    for token in text.split():
        if len(token) < 2 or token[0] not in ("+", "-"):
            continue
        gene = token[1:].upper()
        if not GENE_TOKEN_RE.match(gene) or gene in seen:
            continue
        seen.add(gene)
        shifts.append({
            "gene": gene,
            "direction": 1 if token[0] == "+" else -1,
            "known": gene in vocab,
            "rank": len(shifts) + 1,
        })
    return shifts


def analyze_shifts(shifts: list[dict[str, Any]]) -> dict[str, Any]:
    known = [s for s in shifts if s["known"]]
    old_hits: dict[str, list[str]] = {p: [] for p in OLD_BRIDGE_MARKERS}
    new_hits: dict[str, list[str]] = {p: [] for p in NEW_BRIDGE_PATTERNS}
    old_any: set[str] = set()
    new_any: set[str] = set()

    for s in known:
        g = s["gene"]
        signed = f"{'+' if s['direction'] > 0 else '-'}{g}"
        for prog, markers in OLD_BRIDGE_MARKERS.items():
            if g in markers:
                old_hits[prog].append(signed)
                old_any.add(g)
        for prog, rx in NEW_BRIDGE_PATTERNS.items():
            if rx.match(g):
                new_hits[prog].append(signed)
                new_any.add(g)

    return {
        "total_tokens": len(shifts),
        "known_genes": len(known),
        "up_count": sum(1 for s in known if s["direction"] > 0),
        "down_count": sum(1 for s in known if s["direction"] < 0),
        "old_bridge_covered": len(old_any),
        "new_bridge_covered": len(new_any),
        "old_bridge_programs": old_hits,
        "new_bridge_programs": new_hits,
    }


def pair_divergence(a: list[dict[str, Any]], b: list[dict[str, Any]]) -> dict[str, Any]:
    sa = {s["gene"]: s["direction"] for s in a if s["known"]}
    sb = {s["gene"]: s["direction"] for s in b if s["known"]}
    union = set(sa) | set(sb)
    inter = set(sa) & set(sb)
    jaccard = len(inter) / len(union) if union else 0.0
    opposite_sign = sum(1 for g in inter if sa[g] != sb[g])
    return {
        "jaccard_similarity": round(jaccard, 4),
        "shared_genes": len(inter),
        "union_genes": len(union),
        "opposite_direction_in_shared": opposite_sign,
    }


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# CellGemma Prompt-Style Probe (R0-1)",
        "",
        f"- Mode: `{report['mode']}`",
        f"- Space: `{report['space']}`",
        f"- Timestamp: `{report['at']}`",
        "",
        "## Per-Prompt Results",
        "",
        "| Case | Group | Signal | Known DEGs | Up/Down | Old Bridge Hits | New Family Bridge Hits | Wall (s) |",
        "| --- | --- | --- | ---: | :---: | ---: | ---: | ---: |",
    ]
    for r in report["results"]:
        a = r["analysis"]
        lines.append(
            f"| `{r['id']}` | {r['group']} | `{r['signal']}` | "
            f"{a['known_genes']} | +{a['up_count']}/-{a['down_count']} | "
            f"{a['old_bridge_covered']}/{a['known_genes']} | "
            f"{a['new_bridge_covered']}/{a['known_genes']} | {r['client_wall_sec']} |"
        )
    lines += ["", "## Pairwise Divergence (Lower Jaccard = More Distinct Response)", ""]
    for label, comp in report["comparisons"].items():
        lines.append(
            f"- **{label}**: Jaccard=`{comp['jaccard_similarity']}` "
            f"(shared={comp['shared_genes']}/{comp['union_genes']}, "
            f"opposite_sign={comp['opposite_direction_in_shared']})"
        )
    lines += ["", "## Raw Model Outputs", ""]
    for r in report["results"]:
        lines.append(f"### `{r['id']}`")
        lines.append(f"```text\n{r['text']}\n```")
        lines.append("")
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dry-run", action="store_true", help="Use saved stage1 fixture offline")
    ap.add_argument("--space", default=os.environ.get("CELLGEMMA_SPACE", DEFAULT_SPACE))
    ap.add_argument("--max-new-tokens", type=int, default=256)
    ap.add_argument("--temperature", type=float, default=0.7)
    ap.add_argument("--timeout", type=int, default=180)
    ap.add_argument("--out-json", type=Path)
    ap.add_argument("--out-md", type=Path)
    args = ap.parse_args()

    vocab = set(DEFAULT_VOCAB_FILE.read_text(encoding="utf-8").split())
    genes = " ".join(DEFAULT_GENES_FILE.read_text(encoding="utf-8").split())
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    space_id = normalize_space_id(args.space)
    host = space_to_gradio_host(space_id)

    if not args.dry_run and not token:
        print(
            "HF_TOKEN is unset. Pass HF_TOKEN=... for live probe, or use --dry-run.",
            file=sys.stderr,
        )
        return 2

    fixture_text = DEFAULT_FIXTURE_FILE.read_text(encoding="utf-8").strip()
    results: list[dict[str, Any]] = []
    shifts_by_id: dict[str, list[dict[str, Any]]] = {}

    for case in PROBE_CASES:
        if args.dry_run:
            payload = {"text": fixture_text, "wall_sec": 0.0}
            wall = 0.0
        else:
            try:
                payload, wall = call_space_once(
                    host=host,
                    token=token,
                    genes=genes,
                    perturbation=case["perturbation"],
                    max_new_tokens=args.max_new_tokens,
                    temperature=args.temperature,
                    timeout_sec=args.timeout,
                )
            except urllib.error.HTTPError as err:
                body = err.read().decode("utf-8", errors="replace")[:300]
                print(f"[{case['id']}] HTTP {err.code}: {body}", file=sys.stderr)
                return 1

        if "error" in payload:
            print(f"[{case['id']}] Space error: {payload['error']}", file=sys.stderr)
            return 1

        text = str(payload.get("text", "")).strip()
        shifts = parse_shifts(text, vocab)
        shifts_by_id[case["id"]] = shifts
        results.append({
            "id": case["id"],
            "group": case["group"],
            "signal": case["signal"],
            "perturbation": case["perturbation"],
            "client_wall_sec": wall,
            "space_wall_sec": payload.get("wall_sec"),
            "text": text,
            "analysis": analyze_shifts(shifts),
        })

    comparisons = {
        "artistic_edge vs artistic_calm": pair_divergence(
            shifts_by_id["artistic_edge"], shifts_by_id["artistic_calm"]
        ),
        "bio_stress_tnf vs bio_trophic_fgf2": pair_divergence(
            shifts_by_id["bio_stress_tnf"], shifts_by_id["bio_trophic_fgf2"]
        ),
        "artistic_edge vs bio_stress_tnf": pair_divergence(
            shifts_by_id["artistic_edge"], shifts_by_id["bio_stress_tnf"]
        ),
    }

    report = {
        "mode": "dry-run" if args.dry_run else "live",
        "space": space_id,
        "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "results": results,
        "comparisons": comparisons,
    }

    if args.out_json:
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if args.out_md:
        args.out_md.parent.mkdir(parents=True, exist_ok=True)
        args.out_md.write_text(render_markdown(report) + "\n", encoding="utf-8")

    print(render_markdown(report))
    return 0


if __name__ == "__main__":
    sys.exit(main())
