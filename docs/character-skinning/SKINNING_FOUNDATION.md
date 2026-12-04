# Character Skinning Foundation

## Scope
This stage establishes deterministic vertex-to-deform-bone skin weights for the generated body surface. It does not claim a production-quality anatomical surface, facial detail, clothing, muscle simulation, or a validated animated GLB until those are implemented and tested.

## Current baseline defects
- The current body generator emits six separate loft primitives (head/neck, torso, two arms, two legs), rather than one watertight continuous surface.
- The body fit routine currently copies bone head positions as landmarks and reports a hard-coded 0.98 joint coverage score; it does not geometrically fit the mesh to the skeleton.
- The current body GLB exporter writes a static mesh and a skin-colored material, but no glTF skin, joint nodes, inverse bind matrices, JOINTS_0, or WEIGHTS_0.
- The viewer draws the body as independent static meshes. It is not deformed by the skeleton.

## Skinning data contract
For every body vertex, calculate four influences from the closest points on deforming animation-bone line segments. Use squared-distance falloff, stable tie-breaking by bone index, and normalize weights to sum to one. Store a stable ordered joint-name table and flat JOINTS_0 / WEIGHTS_0 arrays with four entries per vertex. Vertices with no usable deforming bones are a hard error; zero-length bones are ignored and reported.

## Weighting algorithm
1. Read positions in the shared right-handed, +Y-up, meter coordinate system.
2. Build segments from each deforming animation bone's head and tail.
3. For each vertex, project onto every segment and clamp the segment parameter to [0, 1].
4. Rank by squared distance, then stable joint index.
5. Convert the nearest four distances into normalized inverse-square weights with a small meter-space epsilon.
6. Assert finite, non-negative weights and a per-vertex sum within 1e-5 of 1.
7. Preserve joint index ordering as the exact animation-bone order used by the skin node hierarchy.

## Next required stages
- Replace disconnected lofts with a continuous, watertight surface that is generated around the actual skeleton landmarks and joint positions.
- Add glTF skin nodes, inverse bind matrices, JOINTS_0 and WEIGHTS_0 accessors, and verify the GLB round-trip in Three.js.
- Render the skinned mesh in the viewer and confirm the bind pose aligns with the skeleton.
- Add deformation tests at shoulder, elbow, wrist, hip, knee, and ankle poses; measure volume loss, seam gaps, and joint collapse.
- Only after those tests should the body be called a rigged/skinned character.
