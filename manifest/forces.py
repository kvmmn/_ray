"""Deterministic manifestation physics: translates LivingForces into form & light.

When active forces equal the world's baseline forces (delta == 0), every
parameter passes through bit-for-bit untouched so canonical reference worlds
remain 100% faithful. When forces shift, geometry, palettes, lighting, and
atmosphere co-evolve harmoniously.
"""

from __future__ import annotations

import colorsys
from typing import Any, Dict

from .ontology import LivingForces


def _clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else (hi if v > hi else v)


def _shift_hex_color(hex_str: str, d_warmth: float, d_vitality: float, d_tension: float) -> str:
    s = hex_str.lstrip("#")
    if len(s) != 6:
        return hex_str
    r = int(s[0:2], 16) / 255.0
    g = int(s[2:4], 16) / 255.0
    b = int(s[4:6], 16) / 255.0
    h, l, sat = colorsys.rgb_to_hls(r, g, b)

    # Warmth shifts hue subtly between cool twilight indigo/cyan (-) and warm crimson/amber (+)
    # and gently shifts red-blue balance
    h = (h - d_warmth * 0.11) % 1.0
    sat = _clamp(sat * (1.0 + d_vitality * 0.28 + d_warmth * 0.15), 0.0, 1.0)
    l = _clamp(l * (1.0 + d_vitality * 0.14 - d_tension * 0.08), 0.0, 1.0)

    r2, g2, b2 = colorsys.hls_to_rgb(h, l, sat)
    # Subtle warm/cool chromatic tint in RGB
    r2 = _clamp(r2 * (1.0 + d_warmth * 0.18), 0.0, 1.0)
    b2 = _clamp(b2 * (1.0 - d_warmth * 0.22), 0.0, 1.0)
    return "#{:02x}{:02x}{:02x}".format(
        int(round(r2 * 255.0)),
        int(round(g2 * 255.0)),
        int(round(b2 * 255.0)),
    )


def apply_forces_to_lighting(lighting: Dict[str, Any], deltas: Dict[str, float]) -> Dict[str, Any]:
    out = dict(lighting)
    dw = deltas["warmth"]
    dv = deltas["vitality"]
    dt = deltas["tension"]
    de = deltas["erosion"]

    if all(abs(v) < 1e-6 for v in deltas.values()):
        return out

    out["keyIntensity"] = round(_clamp(float(out.get("keyIntensity", 1.8)) * (1.0 + dv * 0.28 + dt * 0.18), 0.5, 3.5), 4)
    out["ambientIntensity"] = round(_clamp(float(out.get("ambientIntensity", 1.2)) * (1.0 - dt * 0.24 + (1.0 - abs(dw)) * 0.04), 0.35, 2.2), 4)
    out["shadowStrength"] = round(_clamp(float(out.get("shadowStrength", 0.72)) + dt * 0.16, 0.2, 0.96), 4)
    out["aoStrength"] = round(_clamp(float(out.get("aoStrength", 0.90)) + dt * 0.08 + de * 0.06, 0.4, 0.98), 4)
    out["exposure"] = round(_clamp(float(out.get("exposure", 0.94)) * (1.0 + dv * 0.12 - dt * 0.06), 0.45, 1.6), 4)
    out["contrast"] = round(_clamp(float(out.get("contrast", 1.06)) + dt * 0.12, 0.85, 1.30), 4)
    out["saturation"] = round(_clamp(float(out.get("saturation", 0.98)) + dv * 0.18 + dw * 0.08, 0.55, 1.35), 4)
    out["fogDensity"] = round(_clamp(float(out.get("fogDensity", 0.062)) * (1.0 + de * 0.25 - dv * 0.15), 0.01, 0.18), 4)

    for key in ("keyColor", "fillColor", "skyColor", "groundColor", "rimColor", "fogColor"):
        if isinstance(out.get(key), str):
            out[key] = _shift_hex_color(out[key], dw * 0.85, dv * 0.4, dt * 0.3)

    return out


def apply_forces_to_palettes(palettes: Dict[str, Any], deltas: Dict[str, float]) -> Dict[str, Any]:
    if all(abs(v) < 1e-6 for v in deltas.values()):
        return {k: dict(v) for k, v in palettes.items()}

    dw = deltas["warmth"]
    dv = deltas["vitality"]
    dt = deltas["tension"]

    out: Dict[str, Any] = {}
    for name, pal in palettes.items():
        p = dict(pal)
        p["subsurface"] = round(_clamp(float(p.get("subsurface", 0.1)) * (1.0 + dv * 0.45 + dw * 0.35), 0.0, 0.95), 4)
        if isinstance(p.get("subsurfaceColor"), str):
            p["subsurfaceColor"] = _shift_hex_color(p["subsurfaceColor"], dw, dv, dt)
        stops = []
        for st in p.get("stops", []):
            stops.append({
                "t": st["t"],
                "color": _shift_hex_color(st["color"], dw, dv, dt),
            })
        p["stops"] = stops
        out[name] = p
    return out


def apply_forces_to_entity_params(collection: str, params: Dict[str, Any], deltas: Dict[str, float]) -> Dict[str, Any]:
    if all(abs(v) < 1e-6 for v in deltas.values()):
        return dict(params)

    p = dict(params)
    dv = deltas["vitality"]
    dw = deltas["warmth"]
    dt = deltas["tension"]
    de = deltas["erosion"]
    dc = deltas["coherence"]

    if collection == "blooms":
        is_mound = bool(p.get("bushMode", False))
        if "radius" in p:
            scale = (1.0 + dv * 0.16) if not is_mound else (1.0 + de * 0.12 - dv * 0.06)
            p["radius"] = round(max(0.15, float(p["radius"]) * scale), 4)
        if not is_mound:
            if "lobeAmp" in p:
                p["lobeAmp"] = round(_clamp(float(p["lobeAmp"]) * (1.0 + dt * 0.30 - dc * 0.18), 0.05, 0.34), 4)
            if "ribAmp" in p:
                p["ribAmp"] = round(_clamp(float(p["ribAmp"]) * (1.0 + dt * 0.25), 0.03, 0.16), 4)
            if "tierCount" in p:
                t_delta = int(round(dv * 2.0))
                p["tierCount"] = max(3, min(9, int(p["tierCount"]) + t_delta))
            if "innerBoost" in p and float(p["innerBoost"]) > 0.0:
                p["innerBoost"] = round(_clamp(float(p["innerBoost"]) * (1.0 + dw * 0.55 + dv * 0.35), 0.0, 0.9), 4)
            if isinstance(p.get("sideTintColor"), str):
                p["sideTintColor"] = _shift_hex_color(p["sideTintColor"], dw * 0.7, dv * 0.4, dt * 0.2)

    elif collection == "citadels":
        if "encrustStrength" in p:
            p["encrustStrength"] = round(_clamp(float(p["encrustStrength"]) * (1.0 + de * 0.55 - dc * 0.25), 0.15, 1.25), 4)
        if "strataFreq" in p:
            p["strataFreq"] = round(_clamp(float(p["strataFreq"]) * (1.0 + dc * 0.22), 18.0, 56.0), 3)
        if "columnScale" in p:
            p["columnScale"] = round(_clamp(float(p["columnScale"]) * (1.0 - de * 0.22 + dc * 0.15), 0.018, 0.065), 4)

    elif collection == "strataWalls":
        if "reliefDepth" in p:
            p["reliefDepth"] = round(_clamp(float(p["reliefDepth"]) * (1.0 + de * 0.32), 0.25, 1.35), 4)

    elif collection == "voxelShelves":
        if "height" in p:
            p["height"] = round(_clamp(float(p["height"]) * (1.0 + de * 0.20), 0.25, 2.0), 4)

    return p
