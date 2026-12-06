"""Compiles a conceptual WorldManifest into a deterministic 3D SDF world.json."""

from __future__ import annotations

import json
import os
from typing import Any, Dict, Optional

from .archetypes import ARCHETYPES
from .forces import (
    apply_forces_to_entity_params,
    apply_forces_to_lighting,
    apply_forces_to_palettes,
)
from .ontology import LivingForces, SeamContract, SemanticEntity, WorldManifest


def load_manifest(path: str) -> WorldManifest:
    with open(path, "r", encoding="utf-8") as f:
        raw = json.load(f)

    seams = {
        edge: SeamContract.from_dict(edge, cfg)
        for edge, cfg in raw.get("seams", {}).items()
    }
    entities = [SemanticEntity.from_dict(e) for e in raw.get("entities", [])]

    return WorldManifest(
        id=str(raw["id"]),
        title=str(raw.get("title", raw["id"])),
        version=str(raw.get("version", "1.0.0")),
        seed=int(raw.get("seed", 42)),
        width=int(raw.get("width", 1024)),
        height=int(raw.get("height", 571)),
        concept=dict(raw.get("concept", {})),
        forces=LivingForces.from_dict(raw.get("forces", {})),
        camera=dict(raw.get("camera", {})),
        lighting=dict(raw.get("lighting", {})),
        palettes=dict(raw.get("palettes", {})),
        seams=seams,
        entities=entities,
    )


def compile_manifest(
    manifest: WorldManifest,
    force_overrides: Optional[Dict[str, Optional[float]]] = None,
    seed_override: Optional[int] = None,
    width_override: Optional[int] = None,
    height_override: Optional[int] = None,
) -> Dict[str, Any]:
    """Compile semantic manifest -> concrete WorldSpec JSON dict for ray-render."""
    active_forces = manifest.forces
    if force_overrides:
        active_forces = active_forces.with_overrides(**force_overrides)

    deltas = active_forces.delta_from(manifest.forces)

    collections: Dict[str, list] = {
        "citadels": [],
        "strataWalls": [],
        "basaltCurtains": [],
        "voxelShelves": [],
        "blooms": [],
    }

    for entity in manifest.entities:
        if entity.archetype not in ARCHETYPES:
            raise ValueError(f"Unknown archetype '{entity.archetype}' on entity '{entity.id}'")
        arch = ARCHETYPES[entity.archetype]
        coll_name = arch["collection"]

        merged = dict(arch["defaults"])
        merged.update(entity.params)
        merged["id"] = entity.id

        modulated = apply_forces_to_entity_params(coll_name, merged, deltas)
        collections[coll_name].append(modulated)

    world_dict: Dict[str, Any] = {
        "name": manifest.id,
        "version": manifest.version,
        "width": width_override if width_override and width_override > 0 else manifest.width,
        "height": height_override if height_override and height_override > 0 else manifest.height,
        "seed": seed_override if seed_override is not None else manifest.seed,
        "_manifest": {
            "title": manifest.title,
            "concept": manifest.concept,
            "baselineForces": manifest.forces.to_dict(),
            "activeForces": active_forces.to_dict(),
            "seams": {k: v.to_dict() for k, v in manifest.seams.items()},
            "entityCount": len(manifest.entities),
        },
        "camera": dict(manifest.camera),
        "lighting": apply_forces_to_lighting(manifest.lighting, deltas),
        "palettes": apply_forces_to_palettes(manifest.palettes, deltas),
        "citadels": collections["citadels"],
        "strataWalls": collections["strataWalls"],
        "basaltCurtains": collections["basaltCurtains"],
        "voxelShelves": collections["voxelShelves"],
        "blooms": collections["blooms"],
    }
    return world_dict


def compile_manifest_file(
    manifest_path: str,
    out_world_path: str,
    force_overrides: Optional[Dict[str, Optional[float]]] = None,
    seed_override: Optional[int] = None,
    width_override: Optional[int] = None,
    height_override: Optional[int] = None,
) -> Dict[str, Any]:
    manifest = load_manifest(manifest_path)
    world_dict = compile_manifest(
        manifest,
        force_overrides=force_overrides,
        seed_override=seed_override,
        width_override=width_override,
        height_override=height_override,
    )
    os.makedirs(os.path.dirname(os.path.abspath(out_world_path)), exist_ok=True)
    with open(out_world_path, "w", encoding="utf-8") as f:
        json.dump(world_dict, f, indent=2)
    return world_dict
