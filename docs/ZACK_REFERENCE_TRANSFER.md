# Zack Reference Transfer — OSTEORIG

Status: architecture transfer specification; no Zack Blender Pack code or assets are copied into OSTEORIG.

## Governing rule

OSTEORIG's anatomical skeleton remains the source of truth. The generated body surface must be derived from the existing skeleton, body measurements, posture, and regional parameters. A generic character mesh must never silently replace the anatomical rig.

## Reference capabilities observed in the Zack Blender Pack

The inspected package contains:
- MPFB2-based human generation and rigging scripts.
- Facial expression shape-key workflows, including blink and jaw-related controls; the face-unit pack is an external dependency.
- Clothing/logo texture workflows.
- Procedural room/kitchen/street scene construction using external Poly Haven assets.
- IK-based walk, turn, and sit examples, plus hand/prop placement.
- Camera keyframing and a fixed 15-shot example.
- Blender render scripts and Colab/Kaggle render notebooks.

These are reference techniques, not evidence that the package provides a general-purpose anatomical mesh engine.

## Transfer map

### 1. Skeleton-driven body surface (highest priority)

Add a body-surface layer that consumes OSTEORIG's existing skeleton and body-region measurements.

Required behavior:
- Preserve the existing skeleton hierarchy, bone names/IDs, coordinate convention, and joint constraints.
- Generate a continuous surface from anatomical regions rather than disconnected primitive shapes.
- Use shared boundary loops or equivalent seam-aware construction between adjacent regions.
- Keep left/right symmetry as a configurable baseline, while allowing measured asymmetry.
- Make gluteal, hip, thigh, shoulder, and torso transitions explicit regions with controllable cross-sections.
- Support existing body presets and age/posture adaptations without changing the skeleton to fit the mesh.
- Keep surface generation deterministic for identical inputs.

Acceptance checks:
- No open seams at region boundaries.
- No inverted faces or zero-area triangles.
- No self-intersections in the neutral pose where practical.
- Surface landmarks remain aligned to the corresponding bones/joints.
- Exported mesh and skeleton retain the same coordinate system and scale.
- Validate child/adult and elderly/posture presets independently.

### 2. Skin and material layer

Borrow the reference package's separation of geometry and appearance, but keep material assignment independent from anatomical generation.

Initial scope:
- Physically based material parameters (base color, roughness, subsurface approximation where supported).
- Region-aware material slots.
- Neutral test material for geometry validation.
- No dependency on downloaded textures for the first deterministic test.

Do not treat a material shader as a substitute for correct body topology.

### 3. Facial controls

Treat facial expression controls as a later module. The reference package demonstrates shape-key-style expression workflows, but relies on an external face-unit pack. OSTEORIG should define its own stable expression schema and must not make core skeleton/body generation depend on that external pack.

### 4. Animation and interaction

Reuse the *concepts* of IK locomotion, turning, sitting, hand placement, and prop interaction only after the current OSTEORIG rig passes structural validation.

Retain OSTEORIG joint constraints as authoritative. Any animation adapter must map to the existing rig and must not overwrite anatomical joint limits.

### 5. Preview and rendering

Use Blender as a validation/render backend for OSTEORIG-generated assets. Keep preview generation separate from the core geometry API so headless generation and GLB export remain usable without a live viewer.

## Implementation sequence

1. Inspect current OSTEORIG body/surface classes and export contracts.
2. Define a versioned body-surface input/output contract.
3. Implement one continuous torso + pelvis + upper-leg test surface using existing skeleton landmarks.
4. Add seam, topology, scale, and landmark validation.
5. Test existing adult, child, and elderly/posture fixtures.
6. Add remaining anatomical regions only after the first surface passes.
7. Add materials, then facial controls, then animation adapters.

## Explicit non-goals

- Do not copy the Zack package's MPFB2 character as OSTEORIG's base character.
- Do not replace OSTEORIG's skeleton, joint constraints, or coordinate conventions.
- Do not import its fixed onion-story shot sequence as an OSTEORIG feature.
- Do not add external asset downloads as a requirement for the first body-surface test.
- Do not claim visual or runtime compatibility until Blender-side tests have actually run.

## Verification status

This document records the transfer design only. It does not claim that any of the above integration code has been implemented or tested. The next implementation step requires inspecting the current OSTEORIG source tree and adapting to its actual class names, APIs, and test structure.
