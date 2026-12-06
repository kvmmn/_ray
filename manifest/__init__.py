"""_ray Semantic, Conceptual & Manifestation Layer.

Bridges high-level poetic/conceptual intent, living forces (aligned with _ray's
Body ontology), reusable morphological archetypes, and cross-world seam contracts
into deterministic 3D SDF scene specifications for the native C++20 renderer.
"""

from .compiler import compile_manifest, load_manifest
from .ontology import LivingForces, SeamContract, SemanticEntity, WorldManifest

__all__ = [
    "LivingForces",
    "SeamContract",
    "SemanticEntity",
    "WorldManifest",
    "compile_manifest",
    "load_manifest",
]
