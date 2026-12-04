# Character Skinning and Continuous Surface

## Implemented in this branch

- Replaced six disconnected loft primitives with a single implicit anatomical surface built from smooth unions of ellipsoids and capsules.
- Polygonizes the implicit field with marching tetrahedra and caches shared grid-edge intersections. The geometry test verifies that every undirected mesh edge is used by exactly two triangles.
- Produces one continuous body primitive with finite positions/normals and bounds derived from the generated vertices.
- Computes four deterministic influences per vertex from the closest points on deforming animation-bone segments. Region-aware Gaussian falloff blends adjacent bones smoothly at shared joints; weights are finite, non-negative, and normalized.
- Builds local rig-node transforms from each bone's actual world-space head/tail segment; the skeleton generator's placeholder local transforms are not trusted. Computes inverse bind matrices from those world bind transforms.
- Positions pelvis, torso, chest, neck, head, shoulders, arms, hips, knees, ankles, and feet from the generated animation skeleton landmarks, and derives sampling bounds from the skeleton extents.
- Exports glTF 2.0 binary with `JOINTS_0`, `WEIGHTS_0`, a `skins` entry, joint nodes, and `inverseBindMatrices`.
- Builds a Three.js `SkinnedMesh` in the viewport and provides a mesh-only view mode.

## Coordinate and geometry conventions

All positions use the engine's right-handed, +Y-up, +Z-forward, meter coordinate system. The body field is currently parameter-driven and uses anatomical ellipsoids/capsules for pelvis, gluteal mass, abdomen, rib cage, shoulders, neck, cranium, arms, hands, thighs, knees, calves, ankles, and feet. The implicit surface is smoothed with a fixed blend radius and sampled at quality-dependent grid resolutions.

The current field is a coherent baseline body volume, not a final photorealistic anatomical model. It does not yet use every skeleton landmark to position its surface, and its hands, feet, face, and soft-tissue contours still need higher anatomical fidelity. The fitting stage now ray-tests deforming bone midpoints against the closed mesh instead of reporting a fixed coverage value.

## Skinning data contract

For every body vertex, calculate four influences from the closest points on deforming animation-bone line segments. Use squared-distance falloff, stable tie-breaking by bone index, and normalize weights to sum to one. Store a stable ordered joint-name table and flat `JOINTS_0` / `WEIGHTS_0` arrays with four entries per vertex. Vertices with no usable deforming bones are a hard error; zero-length bones are ignored and reported.

The generated package stores the complete animation-bone hierarchy separately from the skin joint table. Because the current skeleton generator leaves local transforms and inverse-bind placeholders at identity, `BodySkinRigBuilder` derives each bone's world bind transform from its head/tail segment, computes parent-relative local transforms, and calculates the inverse bind matrix from the world transform. The joint table maps each vertex's joint indices to glTF node indices; inverse bind matrices are kept in exactly that same joint order.

## glTF export

The exporter merges primitive vertex streams in the same order used by skin-weight generation, validates index and weight ranges, and writes aligned GLB buffer views for positions, normals, UVs, joints, weights, triangle indices, and inverse bind matrices. Joint attributes use unsigned-short `VEC4`; weights and inverse bind matrices use float accessors. The mesh node references a glTF skin, and all rig nodes are included in the scene hierarchy.

## Validation completed

- Body skinning tests: four influences per vertex, normalized weights, stable joint indexing, missing deform-bone rejection, and non-finite vertex rejection.
- Rig-transform tests: derive parent-relative bone transforms from world-space segments, verify inverse-bind × bind-world identity, and verify head/tail map into each bone's local frame.
- GLB structure and Three.js `GLTFLoader` round-trip tests: verify the loaded object is a `SkinnedMesh`, has the expected joint hierarchy and skin attributes, and rejects mismatched skin attribute counts.
- Continuous-surface test: verifies a single finite body primitive and checks that every undirected mesh edge is shared by exactly two triangles.
- GitHub Actions on the current branch: TypeScript tests and production build passed.

## Remaining work before production-quality character approval

1. Fit the implicit body field to actual skeleton landmarks and joint positions instead of relying only on template-derived placement.
2. Replace the current body-fit report's copied landmarks / hard-coded coverage score with measured geometric fit metrics.
3. Verify the exported GLB with Three.js `GLTFLoader` and compare loaded bind-pose joint transforms against the source skeleton.
4. Add deformation tests at shoulder, elbow, wrist, hip, knee, and ankle poses; measure volume loss, foldover, joint collapse, and surface discontinuities.
5. Improve anatomical contours, hands, feet, face, skin materials, and age/build/posture-specific soft tissue.
6. Only after those tests should the output be described as a production-ready rigged human character.
