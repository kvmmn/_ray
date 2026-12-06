"""Core semantic & conceptual ontology for _ray generative worlds.

Directly harmonizes with _ray's living-matter vocabulary (vitality, warmth,
tension, coherence) while adding geological/architectural forces (erosion) and
cross-world seam contracts so independently authored worlds can connect.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class LivingForces:
    """Normalized [0..1] experiential forces governing how a world manifests.

    - vitality:  biological/botanical expansion, bloom radiance, petal density
    - warmth:    chromatic temperature (crimson/ember/rose vs indigo/ice-slate)
    - tension:   dramatic contrast, lobe cleft sharpness, shadow depth
    - erosion:   geological age, fractal encrustation, fractured basalt columns
    - coherence: architectural order vs wild organic irregularity
    """

    vitality: float = 0.65
    warmth: float = 0.60
    tension: float = 0.70
    erosion: float = 0.65
    coherence: float = 0.75

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "LivingForces":
        return cls(
            vitality=float(data.get("vitality", 0.65)),
            warmth=float(data.get("warmth", 0.60)),
            tension=float(data.get("tension", 0.70)),
            erosion=float(data.get("erosion", 0.65)),
            coherence=float(data.get("coherence", 0.75)),
        )

    def with_overrides(self, **kwargs: Optional[float]) -> "LivingForces":
        def clamp(v: float) -> float:
            return max(0.0, min(1.0, v))

        return LivingForces(
            vitality=clamp(self.vitality if kwargs.get("vitality") is None else float(kwargs["vitality"])),
            warmth=clamp(self.warmth if kwargs.get("warmth") is None else float(kwargs["warmth"])),
            tension=clamp(self.tension if kwargs.get("tension") is None else float(kwargs["tension"])),
            erosion=clamp(self.erosion if kwargs.get("erosion") is None else float(kwargs["erosion"])),
            coherence=clamp(self.coherence if kwargs.get("coherence") is None else float(kwargs["coherence"])),
        )

    def delta_from(self, baseline: "LivingForces") -> Dict[str, float]:
        return {
            "vitality": self.vitality - baseline.vitality,
            "warmth": self.warmth - baseline.warmth,
            "tension": self.tension - baseline.tension,
            "erosion": self.erosion - baseline.erosion,
            "coherence": self.coherence - baseline.coherence,
        }

    def to_dict(self) -> Dict[str, float]:
        return {
            "vitality": round(self.vitality, 4),
            "warmth": round(self.warmth, 4),
            "tension": round(self.tension, 4),
            "erosion": round(self.erosion, 4),
            "coherence": round(self.coherence, 4),
        }


@dataclass(frozen=True)
class SeamContract:
    """Semantic & spatial boundary signature enabling world-to-world stitching."""

    edge: str  # west | east | horizon | foreground
    elevation: float  # normalized vertical anchor [0..1]
    dominant_archetype: str
    palette_anchor: str
    atmosphere_tone: str
    continuity_tags: List[str] = field(default_factory=list)
    notes: str = ""

    @classmethod
    def from_dict(cls, edge: str, data: Dict[str, Any]) -> "SeamContract":
        return cls(
            edge=edge,
            elevation=float(data.get("elevation", 0.5)),
            dominant_archetype=str(data.get("dominantArchetype", "")),
            palette_anchor=str(data.get("paletteAnchor", "")),
            atmosphere_tone=str(data.get("atmosphereTone", "")),
            continuity_tags=list(data.get("continuityTags", [])),
            notes=str(data.get("notes", "")),
        )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "edge": self.edge,
            "elevation": self.elevation,
            "dominantArchetype": self.dominant_archetype,
            "paletteAnchor": self.palette_anchor,
            "atmosphereTone": self.atmosphere_tone,
            "continuityTags": self.continuity_tags,
            "notes": self.notes,
        }


@dataclass
class SemanticEntity:
    """A meaningful inhabitant or geological structure in the world.

    Pairs poetic/structural intent (role, archetype, essence, narrativeWeight)
    with concrete spatial & morphological parameters compiled into 3D SDF forms.
    """

    id: str
    name: str
    role: str        # monument | sovereign | threshold | sentinel | ember | relic | canopy | substrate | accent
    archetype: str   # key into manifest.archetypes.ARCHETYPES
    essence: str     # concise conceptual description of what this form embodies
    layer: str       # canopy | back | citadel | hero | midground | foreground
    narrative_weight: float = 0.5
    params: Dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SemanticEntity":
        return cls(
            id=str(data["id"]),
            name=str(data.get("name", data["id"])),
            role=str(data.get("role", "accent")),
            archetype=str(data["archetype"]),
            essence=str(data.get("essence", "")),
            layer=str(data.get("layer", "midground")),
            narrative_weight=float(data.get("narrativeWeight", 0.5)),
            params=dict(data.get("params", {})),
        )


@dataclass
class WorldManifest:
    """Top-level conceptual, semantic, and manifestation blueprint of a world."""

    id: str
    title: str
    version: str
    seed: int
    width: int
    height: int
    concept: Dict[str, Any]
    forces: LivingForces
    camera: Dict[str, Any]
    lighting: Dict[str, Any]
    palettes: Dict[str, Any]
    seams: Dict[str, SeamContract]
    entities: List[SemanticEntity]
