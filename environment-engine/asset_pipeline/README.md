# Classroom asset-backed quality pass

This pass leaves the original classroom generator intact as a functional prototype and adds a separate, reproducible asset acquisition and PBR post-processing stage.

## Source and licence
- Provider: Poly Haven public API at https://api.polyhaven.com
- Asset licence: CC0 1.0
- API access is free, including commercial use. Use a unique User-Agent and visibly credit Poly Haven when using its live API.
- The fetcher records asset IDs, source URLs, file sizes and SHA-256 digests in asset-pack/manifest.json.

## Pipeline
1. fetch_polyhaven_assets.py queries the catalog for wood, plaster, concrete and metal PBR textures, a daylight HDRI, and available furniture/classroom props.
2. Blender applies downloaded base-colour, roughness, normal and height maps to matching material slots.
3. A selected HDRI is used for environment illumination when available.
4. Downloaded models are imported into a hidden staging collection. They are not auto-placed: their dimensions, origins, orientation and mesh quality must be inspected before replacing furniture.
5. The final blend, GLB and preview are regenerated after PBR application.

## Quality gate
A successful asset download or render is not proof of photorealism. Visually inspect the output. Promote furniture models from staging only after checking scale, orientation, mesh quality, materials and camera composition. The smoke-test profile is not the final render profile.

## Attribution
The application must show “Powered by Poly Haven” in its asset credits/UI while using the live API.
