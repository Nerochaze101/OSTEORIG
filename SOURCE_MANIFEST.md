# OsteoRig Body Engine Source Code Manifest

Archive: `osteorig_body_engine_source.zip`

## Included Files (Original Project Paths Preserved)

| Original Project Path | Purpose / Category | Lines | Bytes | SHA-256 (12 chars) |
| :--- | :--- | ---: | ---: | :--- |
| `src/engine/body/bodyTypes.ts` | Body parameter types, mesh & validation interfaces | 143 | 3779 | `f348b412c7bd` |
| `src/engine/body/BodyTemplateManager.ts` | BodyTemplateManager & 7 parametric body template definitions | 187 | 5589 | `bce9e80ccd80` |
| `src/engine/body/BodyParameterEngine.ts` | BodyParameterEngine, build presets, defaults & range validation | 156 | 5563 | `d96446d95d27` |
| `src/engine/body/BodyProportionEngine.ts` | BodyProportionEngine (developmental age ratios & posture offsets) | 55 | 1656 | `755629c32e78` |
| `src/engine/body/BodyGeometryGenerator.ts` | BodyGeometryGenerator (parametric lofted mesh & inline UVs) | 181 | 6673 | `8edbebcfb3ac` |
| `src/engine/body/BodySkeletonFittingEngine.ts` | BodySkeletonFittingEngine & BodyTopologyValidator | 88 | 3544 | `b3ad77998fca` |
| `src/engine/body/BodyMeshExporter.ts` | BodyMeshExporter (GLB 2.0 binary & JSON metadata) | 127 | 4821 | `a5d24ffb39f0` |
| `src/engine/body/BodyGenerationService.ts` | BodyGenerationService orchestrator | 69 | 2630 | `e8bfd7d97954` |
| `src/engine/types.ts` | Core OsteoRig skeleton TypeScript contracts | 468 | 12224 | `55fa73945087` |
| `src/engine/coordinates.ts` | Shared 3D coordinate, vector, quaternion & matrix utilities | 234 | 7471 | `cbea9df6bcc5` |
| `src/engine/schemas.ts` | Zod API request/response schemas (skeleton endpoints) | 140 | 5482 | `0fa6a2564bba` |
| `src/engine/SkeletonPipeline.ts` | SkeletonPipeline (imported directly by BodyGenerationService) | 249 | 8590 | `571730f1e084` |
| `src/engine/SkeletonTemplateManager.ts` | SkeletonTemplateManager (dependency of SkeletonPipeline) | 249 | 7814 | `5a5e9e763a61` |
| `src/engine/SkeletalProportionEngine.ts` | SkeletalProportionEngine (dependency of SkeletonPipeline) | 484 | 18246 | `af2fdf5f590c` |
| `src/engine/AnatomicalSkeletonGenerator.ts` | AnatomicalSkeletonGenerator (dependency of SkeletonPipeline) | 918 | 36136 | `2dc8d24917d8` |
| `src/engine/AnimationRigBuilder.ts` | AnimationRigBuilder (dependency of SkeletonPipeline) | 437 | 13658 | `3bf2c6e273a3` |
| `src/engine/BoneHierarchyGenerator.ts` | BoneHierarchyGenerator (dependency of SkeletonPipeline) | 126 | 4173 | `a25a947bcba1` |
| `src/engine/BoneOrientationEngine.ts` | BoneOrientationEngine (dependency of skeleton generators) | 116 | 4017 | `19d9f191e287` |
| `src/engine/BonePositioningEngine.ts` | BonePositioningEngine (dependency of skeleton generators) | 288 | 10489 | `02c7817d0081` |
| `src/engine/JointConstraintEngine.ts` | JointConstraintEngine (dependency of JointGenerator) | 441 | 20018 | `767d837d1420` |
| `src/engine/JointGenerator.ts` | JointGenerator (dependency of SkeletonPipeline) | 269 | 15240 | `a6c2c8013755` |
| `src/engine/RestPoseGenerator.ts` | RestPoseGenerator (dependency of SkeletonPipeline) | 61 | 2076 | `f2bf9db83516` |
| `src/engine/SkeletonValidator.ts` | SkeletonValidator (dependency of SkeletonPipeline) | 614 | 21835 | `32ae868a53f7` |
| `src/engine/SkeletonExporter.ts` | SkeletonExporter (dependency of SkeletonPipeline) | 275 | 8799 | `fcf8922fcad8` |
| `src/engine/MCPToolAPI.ts` | MCPToolAPI (imported by server.ts) | 377 | 16562 | `3233b79b942b` |
| `server.ts` | Express server with /api/body/* and /api/skeleton/* routes | 534 | 18819 | `ec6a10ad4ee1` |
| `src/components/BodyGeneratorPanel.tsx` | Body parameter & export UI panel | 245 | 10342 | `bd012fc30c90` |
| `src/components/ThreeJSkeletonViewer.tsx` | Three.js 3D viewport rendering skeleton & generated body mesh | 714 | 24796 | `680cc72e428a` |
| `src/App.tsx` | Main application integrating body generation, viewer modes & API calls | 876 | 34783 | `ddb344c7d1b7` |
| `src/api/client.ts` | Frontend API client (skeleton endpoints & GLB binary validation) | 157 | 5011 | `00f8c1b966c6` |
| `tests/skeleton-engine.test.ts` | Existing skeleton engine Vitest suite (only test file in tests/) | 320 | 12965 | `cff219f0719c` |
| `package.json` | NPM package dependencies & scripts | 42 | 1028 | `0f67e35dff22` |
| `tsconfig.json` | TypeScript compiler configuration | 28 | 561 | `cbc914147cc2` |
| `vite.config.ts` | Vite bundler configuration | 44 | 1476 | `5c317b39e41c` |

## Requested Items Mapped & Missing / Consolidated Files

### Present in Repository
1. **BodyParameterEngine**: `src/engine/body/BodyParameterEngine.ts`
2. **BodyProportionEngine**: `src/engine/body/BodyProportionEngine.ts`
3. **BodyTemplateManager**: `src/engine/body/BodyTemplateManager.ts`
4. **BodyGenerationService**: `src/engine/body/BodyGenerationService.ts`
5. **Body geometry-generation modules**: `src/engine/body/BodyGeometryGenerator.ts`
6. **Body parameter types and interfaces**: `src/engine/body/bodyTypes.ts` (and `src/engine/types.ts`)
7. **Body template definitions**: `BODY_TEMPLATES` in `src/engine/body/BodyTemplateManager.ts`
8. **Body skeleton-fitting engine**: `src/engine/body/BodySkeletonFittingEngine.ts`
9. **Body topology validation**: `BodyTopologyValidator` class inside `src/engine/body/BodySkeletonFittingEngine.ts`
10. **Body mesh exporter**: `src/engine/body/BodyMeshExporter.ts`
11. **Body-generation API routes**: `server.ts` (`GET /api/body/templates`, `POST /api/body/generate`, `GET /api/body/:bodyId`, `GET /api/body/:bodyId/mesh`, `GET /api/body/:bodyId/export`)
12. **API request and response schemas**: `src/engine/schemas.ts` (skeleton Zod schemas) + `GenerateBodyRequest` TS interface in `src/engine/body/BodyParameterEngine.ts`
13. **Existing body-build presets**: `src/engine/body/BodyParameterEngine.ts` (`slim`, `frail`, `average`, `athletic`, `stocky`, `heavy`, `obese`) & `src/engine/body/BodyTemplateManager.ts`

### Missing Files / Unimplemented Components Identified
- **Existing body-generation tests (`tests/body-engine.test.ts` or similar)**: **MISSING.** Only `tests/skeleton-engine.test.ts` exists in `tests/`. No automated tests exist for the body-generation subsystem.
- **Separate `BodyTopologyValidator.ts` file**: **NOT A SEPARATE FILE.** `BodyTopologyValidator` is exported from `src/engine/body/BodySkeletonFittingEngine.ts`.
- **Separate `BodyUVGenerator.ts` file**: **MISSING.** UV coordinates `(u, v)` are generated inline inside `src/engine/body/BodyGeometryGenerator.ts`.
- **Separate `BodyAnatomyMapper.ts` file**: **MISSING.** Bone landmark mapping is currently a simple loop inside `src/engine/body/BodySkeletonFittingEngine.ts`.
- **Dedicated Zod schemas for `/api/body/*` routes**: **MISSING from `src/engine/schemas.ts`.** `server.ts` passes `req.body` straight into `bodyGenerationService.generateBody(req.body)` without Zod parsing.
- **Missing REST endpoints in `server.ts`**: `GET /api/body/templates/:templateId`, `POST /api/body/:bodyId/fit`, `POST /api/body/:bodyId/validate`, and `glTF` JSON export (`?format=gltf`) on `GET /api/body/:bodyId/export`.
- **Missing build presets in `BodyParameterEngine.ts`**: `muscular` and `lean_elderly` presets are not yet implemented.
