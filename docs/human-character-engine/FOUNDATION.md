# Human Character Engine — Skeleton Foundation

## Development track

The Human Character Engine is the primary active development track. Environment-engine work remains isolated and is not a dependency of character generation.

## Coordinate contract

- Right-handed coordinates.
- +Y is up.
- +Z is anterior / character-forward.
- +X is anatomical left.
- Internal distances are metres.
- API stature inputs are centimetres or metres as explicitly named.
- API joint angles are degrees; internal rotations use radians.
- glTF is the interchange format. Blender conversion is explicit and must not be silently mixed with the internal convention.

This convention is the contract for the anatomical skeleton, animation rig, joints, body surface and future animation systems.

## Skeleton architecture

The engine maintains two related representations:

1. **Anatomical reference skeleton** — the adult 206-bone anatomical inventory, including fused adult bones represented with constituent-part metadata (for example, the os coxae and sternum). This is the detailed reference layer.
2. **Animation skeleton** — a smaller deforming rig designed for character animation. It is mapped explicitly to the anatomical layer; it is not expected to contain 206 deforming controls.

The two layers must retain stable IDs and a deterministic mapping. Skinning must target the animation rig, while anatomical landmarks and future muscle attachments may reference the anatomical layer.

## Foundation acceptance criteria

- 206 unique anatomical bone records for the standard adult reference profile.
- No duplicate IDs.
- Every non-root parent ID resolves to an existing bone.
- Parent/child links are reciprocal.
- Exactly one root in the anatomical hierarchy.
- Finite head/tail coordinates and strictly positive bone lengths.
- Left/right paired structures use the declared +X-left convention.
- Fused structures retain constituent metadata rather than being incorrectly counted as separate adult bones.
- Validation reports structural failures rather than silently accepting malformed topology.
- Exported skeleton data preserves stable IDs, names, parentage, rest transforms and coordinate metadata.

## Important scope distinction

A bone record and a visible anatomical bone mesh are different deliverables. The current skeleton generator produces structured bone records and rig hierarchy data. A later visualization/geometry pass must create actual bone-shaped meshes (or a diagnostic bone display) for inspection. The skeleton must pass structural validation before that visual layer is treated as approved.

Likewise, 206 anatomical reference bones are not 206 independently animated deforming controls. The animation rig is a separate optimized layer.

## Build sequence

1. Skeleton inventory, landmarks, topology, coordinate frames and validation.
2. Joint graph, local joint frames, degrees of freedom, anatomical ROM and rig-safe limits.
3. Animation rig, IK chains, pole vectors, foot/hand controls and pose validation.
4. Muscle/tendon attachment and soft-tissue deformation.
5. Body surface generation, topology, UVs and material regions.
6. Skin weights, deformation tests and corrective shapes.
7. Facial structure, facial controls and expression deformation.
8. Animation retargeting, motion tests and production exports.

Each stage must have automated tests and inspectable artifacts. A passing unit test is not by itself proof of anatomical or visual accuracy.
