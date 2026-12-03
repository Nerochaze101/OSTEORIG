# OsteoRig Engine — Technical Documentation

## 1. System Purpose & Architecture

OsteoRig Engine is a modular Human Skeleton and Joint Generation Engine designed as the foundational module of a 3D human character-generation platform. It acts as a specialized, deterministic execution engine invoked via REST API or an MCP connector by an external orchestrator (such as Claude AI).

### Core Modules
- `SkeletonTemplateManager` (`src/engine/SkeletonTemplateManager.ts`): Manages 9 reusable base skeletal templates (`adult_neutral`, `adult_masculine`, `adult_feminine`, `elderly_adult`, `child`, `adolescent`, `athletic`, `tall`, `short`).
- `SkeletalProportionEngine` (`src/engine/SkeletalProportionEngine.ts`): Computes coherent bone segment lengths, developmental age-group ratios (`infant` through `elderly_adult`), sex-related skeletal widths, posture curvatures, and mobility profiles.
- `BonePositioningEngine` (`src/engine/BonePositioningEngine.ts`): Calculates connected 3D anatomical landmarks in meters for both `A_POSE` and `T_POSE`.
- `BoneOrientationEngine` (`src/engine/BoneOrientationEngine.ts`): Resolves consistent local bone axes (`+Y` head-to-tail, `+Z` forward reference), parent-relative local transforms, world matrices, and column-major inverse bind matrices.
- `BoneHierarchyGenerator` (`src/engine/BoneHierarchyGenerator.ts`): Synchronizes parent-child hierarchies and constructs explicit bidirectional anatomical-to-animation bone mappings.
- `AnatomicalSkeletonGenerator` (`src/engine/AnatomicalSkeletonGenerator.ts`): Produces the 206-bone adult anatomical reference skeleton with fused-part metadata (Os Coxae Ilium/Ischium/Pubis, Sternum Manubrium/Body/Xiphoid, Sacrum S1–S5).
- `AnimationRigBuilder` (`src/engine/AnimationRigBuilder.ts`): Builds the standardized, retargeting-ready animation skeleton (~60–80 deform bones).
- `JointGenerator` & `JointConstraintEngine` (`src/engine/JointGenerator.ts`, `src/engine/JointConstraintEngine.ts`): Generates articulated joints with joint-specific multi-axis rotation limits across three layers (`anatomical`, `animationRig`, `characterRestricted`).
- `RestPoseGenerator` (`src/engine/RestPoseGenerator.ts`): Deterministic switching between `A_POSE` and `T_POSE`.
- `SkeletonValidator` (`src/engine/SkeletonValidator.ts`): Structural, geometric, anatomical, and animation-rig validator.
- `SkeletonExporter` (`src/engine/SkeletonExporter.ts`): Spec-compliant glTF 2.0 binary (`.glb`), `.gltf`, and authoritative `.json` metadata exporter.
- `ThreeJSkeletonViewer` (`src/components/ThreeJSkeletonViewer.tsx`): Interactive Three.js WebGL viewport supporting raycast bone/joint selection, Perspective/Orthographic switching, camera presets, and `GLTFLoader` round-trip verification.
- `MCPToolAPI` (`src/engine/MCPToolAPI.ts`): 18 Zod-validated, read/write-controlled MCP service functions.

---

## 2. Coordinate System & Unit Conventions

- **Internal Spatial Units**: Meters (`m`). Character stature is accepted in `height_cm` or `height_m`.
- **Angle Units**: Degrees (`°`) in API & JSON metadata; radians (`rad`) in Three.js / glTF quaternions and runtime math.
- **glTF 2.0 / Three.js Coordinate System**:
  - Right-handed Y-up
  - `+X`: Character's anatomical **Left**
  - `+Y`: Superior (**Up**)
  - `+Z`: Anterior (**Forward**)
- **Blender Compatibility**:
  - Blender uses Right-handed Z-up (`+X = Left`, `-Y = Forward`, `+Z = Up`).
  - Conversion from glTF Y-up to Blender Z-up is a `+90°` rotation about `+X`: `q = [0.707107, 0, 0, 0.707107]`, mapping `(x, y, z) -> (x, -z, y)`.

---

## 3. Two-Skeleton Representation & Naming Standard

1. **Anatomical Reference Skeleton (206 bones)**:
   - Axial (80): Cranium (8), Facial (14), Auditory Ossicles (6), Hyoid (1), Cervical C1–C7 (7), Thoracic T1–T12 (12), Lumbar L1–L5 (5), Sacrum (1), Coccyx (1), Sternum (1), Ribs 1–12 L/R (24).
   - Appendicular (126): Clavicles (2), Scapulae (2), Humeri (2), Radii (2), Ulnae (2), Carpals (16), Metacarpals (10), Hand Phalanges (28), Os Coxae (2), Femurs (2), Patellae (2), Tibiae (2), Fibulae (2), Tarsals (14), Metatarsals (10), Foot Phalanges (28).
2. **Animation-Ready Skeleton (~65–80 deform bones)**:
   - Standardized retargetable names: `root`, `pelvis`, `spine_01`, `spine_02`, `spine_03`, `chest`, `neck_01`, `neck_02`, `head`, `clavicle_l/r`, `upper_arm_l/r`, `forearm_l/r`, `hand_l/r`, finger chains (`thumb_01..02_l/r`, `index_01..03_l/r`, `middle_01..03_l/r`, `ring_01..03_l/r`, `little_01..03_l/r`), `thigh_l/r`, `shin_l/r`, `foot_l/r`, `toe_l/r`, plus optional toes and facial bones (`jaw`, `eye_l`, `eye_r`).

---

## 4. API & MCP Endpoints

- `GET /api/skeleton/templates`
- `POST /api/skeleton/generate` (supports `options.async: true` returning `202` + `job_id`)
- `POST /api/skeleton/adapt`
- `GET /api/skeleton/:skeletonId`
- `GET /api/skeleton/:skeletonId/hierarchy`
- `GET /api/skeleton/:skeletonId/joints`
- `GET /api/skeleton/:skeletonId/validate`
- `POST /api/skeleton/:skeletonId/rest-pose`
- `PATCH /api/skeleton/:skeletonId/bones/:boneId`
- `PATCH /api/skeleton/:skeletonId/joints/:jointId`
- `GET /api/skeleton/:skeletonId/export?format=glb|gltf|json&target=animation|anatomical`
- `GET /api/jobs/:jobId`
- `POST /api/jobs/:jobId/cancel`
- `GET /api/mcp/tools`
- `POST /api/mcp/invoke/:toolName`
