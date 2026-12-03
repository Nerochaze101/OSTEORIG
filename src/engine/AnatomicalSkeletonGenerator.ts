import { boneOrientationEngine } from './BoneOrientationEngine.ts';
import { bonePositioningEngine } from './BonePositioningEngine.ts';
import { roundVec3, vec3Add, vec3Sub } from './coordinates.ts';
import type {
  AnatomicalRegion,
  BoneRecord,
  BoneSide,
  FusedBonePart,
  RestPoseType,
  SkeletalProportions,
  Vec3,
} from './types.ts';

function makeBone(params: {
  id: string;
  name: string;
  anatomicalName: string;
  animationRigName: string | null;
  region: AnatomicalRegion;
  side: BoneSide;
  parentId: string | null;
  head: Vec3;
  tail: Vec3;
  fusedParts?: FusedBonePart[];
  landmarks?: Array<{ name: string; description: string; pos: Vec3 }>;
}): BoneRecord {
  const head = roundVec3(params.head);
  let tail = roundVec3(params.tail);
  // Ensure positive non-zero bone length
  const dist = Math.hypot(tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]);
  if (dist < 0.002) {
    tail = roundVec3([head[0], head[1] + 0.005, head[2]]);
  }

  return {
    id: params.id,
    name: params.name,
    anatomicalName: params.anatomicalName,
    animationRigName: params.animationRigName,
    region: params.region,
    side: params.side,
    parentId: params.parentId,
    childIds: [],
    headPosition: head,
    tailPosition: tail,
    localPosition: [0, 0, 0],
    worldPosition: head,
    localRotation: [0, 0, 0, 1],
    worldRotation: [0, 0, 0, 1],
    localEulerDeg: [0, 0, 0],
    length: Math.hypot(tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]),
    direction: [0, 1, 0],
    orientation: {
      primaryAxis: '+Y',
      secondaryAxis: '+Z',
      forwardVector: [0, 0, 1],
      upVector: [0, 1, 0],
      rightVector: [1, 0, 0],
      eulerDegXYZ: [0, 0, 0],
    },
    restTransform: {
      position: [0, 0, 0],
      quaternion: [0, 0, 0, 1],
      scale: [1, 1, 1],
      localMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      worldMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      inverseBindMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    },
    fusedParts: params.fusedParts,
    landmarks: params.landmarks?.map((l) => ({
      name: l.name,
      description: l.description,
      localOffset: roundVec3(vec3Sub(l.pos, head)),
      worldPosition: roundVec3(l.pos),
    })),
    isDeforming: false,
    isHelper: false,
    inAnimationSkeleton: false,
    inAnatomicalSkeleton: true,
    associatedJointIds: [],
    mappedBoneIds: [],
    validationStatus: 'unvalidated',
  };
}

/**
 * Generates the complete 206-bone Adult Anatomical Reference Skeleton.
 * Breakdown:
 *  - Cranium (8) + Facial (14) + Auditory Ossicles (6) + Hyoid (1) = 29
 *  - Vertebral Column: C1-C7 (7) + T1-T12 (12) + L1-L5 (5) + Sacrum (1) + Coccyx (1) = 26
 *  - Thoracic Cage: Sternum (1 with Manubrium/Body/Xiphoid parts) + 12 pairs of Ribs (24) = 25
 *  - Pectoral Girdle: Clavicle L/R (2) + Scapula L/R (2) = 4
 *  - Upper Limbs: Humerus/Radius/Ulna (6) + Carpals (16) + Metacarpals (10) + Hand Phalanges (28) = 60
 *  - Pelvic Girdle: Os Coxae L/R (2 with Ilium/Ischium/Pubis fused parts) = 2
 *  - Lower Limbs: Femur/Patella/Tibia/Fibula (8) + Tarsals (14) + Metatarsals (10) + Foot Phalanges (28) = 60
 * Total = 206 bones.
 */
export class AnatomicalSkeletonGenerator {
  generate(proportions: SkeletalProportions, restPose: RestPoseType): BoneRecord[] {
    const lm = bonePositioningEngine.computeLandmarks(proportions, restPose);
    const { axial, left, right } = lm;
    const bones: BoneRecord[] = [];
    const hH = proportions.headHeightMeters;

    // 1. SACRUM & COCCYX (Root of anatomical skeleton)
    bones.push(
      makeBone({
        id: 'anat_sacrum',
        name: 'sacrum',
        anatomicalName: 'Os Sacrum (S1–S5 fused)',
        animationRigName: 'pelvis',
        region: 'pelvis',
        side: 'centre',
        parentId: null,
        head: axial.sacrumHead,
        tail: axial.sacrumTail,
        fusedParts: [
          { id: 'sacral_s1', name: 'S1', anatomicalName: 'First Sacral Segment', description: 'Promontory and alae', relativeCenterOffset: [0, 0, 0] },
          { id: 'sacral_s2', name: 'S2', anatomicalName: 'Second Sacral Segment', description: 'Fused sacral body S2', relativeCenterOffset: [0, -0.02, -0.005] },
          { id: 'sacral_s3', name: 'S3', anatomicalName: 'Third Sacral Segment', description: 'Fused sacral body S3', relativeCenterOffset: [0, -0.04, -0.01] },
          { id: 'sacral_s4', name: 'S4', anatomicalName: 'Fourth Sacral Segment', description: 'Fused sacral body S4', relativeCenterOffset: [0, -0.06, -0.015] },
          { id: 'sacral_s5', name: 'S5', anatomicalName: 'Fifth Sacral Segment', description: 'Sacral hiatus apex', relativeCenterOffset: [0, -0.08, -0.018] },
        ],
        landmarks: [
          { name: 'Sacral Promontory', description: 'Anterior superior margin of S1', pos: axial.sacrumHead },
        ],
      })
    );

    bones.push(
      makeBone({
        id: 'anat_coccyx',
        name: 'coccyx',
        anatomicalName: 'Os Coccygis (Co1–Co4 fused)',
        animationRigName: 'pelvis',
        region: 'spine',
        side: 'centre',
        parentId: 'anat_sacrum',
        head: axial.sacrumTail,
        tail: axial.coccyxTail,
      })
    );

    // 2. LUMBAR VERTEBRAE (L5 -> L1)
    let prevSpineId = 'anat_sacrum';
    for (let i = 0; i < 5; i++) {
      const level = 5 - i; // L5, L4, L3, L2, L1
      const id = `anat_lumbar_l${level}`;
      const head = axial.lumbarHeads[i];
      const tail = i < 4 ? axial.lumbarHeads[i + 1] : axial.lumbarTop;
      const animTarget = level >= 4 ? 'spine_01' : 'spine_02';
      bones.push(
        makeBone({
          id,
          name: `lumbar_l${level}`,
          anatomicalName: `Vertebra Lumbalis L${level}`,
          animationRigName: animTarget,
          region: 'spine',
          side: 'centre',
          parentId: prevSpineId,
          head,
          tail,
        })
      );
      prevSpineId = id;
    }

    // 3. THORACIC VERTEBRAE (T12 -> T1)
    for (let i = 0; i < 12; i++) {
      const level = 12 - i; // T12 .. T1
      const id = `anat_thoracic_t${level}`;
      const head = axial.thoracicHeads[i];
      const tail = i < 11 ? axial.thoracicHeads[i + 1] : axial.thoracicTop;
      const animTarget = level >= 9 ? 'spine_02' : level >= 5 ? 'spine_03' : 'chest';
      bones.push(
        makeBone({
          id,
          name: `thoracic_t${level}`,
          anatomicalName: `Vertebra Thoracica T${level}`,
          animationRigName: animTarget,
          region: 'spine',
          side: 'centre',
          parentId: prevSpineId,
          head,
          tail,
        })
      );
      prevSpineId = id;
    }

    // 4. CERVICAL VERTEBRAE (C7 -> C1)
    for (let i = 0; i < 7; i++) {
      const level = 7 - i; // C7 .. C1
      const id = `anat_cervical_c${level}`;
      const head = axial.cervicalHeads[i];
      const tail = i < 6 ? axial.cervicalHeads[i + 1] : axial.atlantoOccipital;
      const animTarget = level >= 4 ? 'neck_01' : 'neck_02';
      bones.push(
        makeBone({
          id,
          name: `cervical_c${level}`,
          anatomicalName:
            level === 1
              ? 'Atlas (Vertebra Cervicalis C1)'
              : level === 2
                ? 'Axis (Vertebra Cervicalis C2)'
                : `Vertebra Cervicalis C${level}`,
          animationRigName: animTarget,
          region: 'spine',
          side: 'centre',
          parentId: prevSpineId,
          head,
          tail,
        })
      );
      prevSpineId = id;
    }

    // 5. THORACIC CAGE: STERNUM (1) + 12 PAIRS OF RIBS (24) = 25
    bones.push(
      makeBone({
        id: 'anat_sternum',
        name: 'sternum',
        anatomicalName: 'Sternum (Manubrium, Corpus, Processus Xiphoideus)',
        animationRigName: 'chest',
        region: 'thorax',
        side: 'centre',
        parentId: 'anat_thoracic_t3',
        head: axial.sternumTop,
        tail: axial.sternumBottom,
        fusedParts: [
          { id: 'manubrium', name: 'Manubrium Sterni', anatomicalName: 'Manubrium of Sternum', description: 'Articulates with clavicles & rib 1', relativeCenterOffset: [0, 0, 0] },
          { id: 'sternum_body', name: 'Corpus Sterni', anatomicalName: 'Body of Sternum', description: 'Articulates with costal cartilages 2–7', relativeCenterOffset: [0, -0.06, 0.005] },
          { id: 'xiphoid_process', name: 'Processus Xiphoideus', anatomicalName: 'Xiphoid Process', description: 'Inferior sternal tip', relativeCenterOffset: [0, -0.12, 0] },
        ],
        landmarks: [
          { name: 'Jugular Notch', description: 'Suprasternal notch', pos: axial.sternumTop },
          { name: 'Sternal Angle', description: 'Manubriosternal junction (Angle of Louis)', pos: vec3Add(axial.sternumTop, [0, -0.04, 0.008]) },
          { name: 'Xiphoid Tip', description: 'Inferior sternal landmark', pos: axial.sternumBottom },
        ],
      })
    );

    const chestHalfW = proportions.shoulderWidthMeters * 0.36;
    const chestDepth = proportions.chestDepthMeters;
    for (let rib = 1; rib <= 12; rib++) {
      const idx = 12 - rib; // T1..T12 index in thoracicHeads (0=T12..11=T1)
      const tPos = axial.thoracicHeads[idx];
      const ribFraction = Math.sin((rib / 12.5) * Math.PI * 0.88 + 0.2);
      const ribRadiusX = chestHalfW * (0.48 + 0.55 * ribFraction);
      const ribForwardZ = chestDepth * (0.42 + 0.48 * ribFraction);
      const ribDropY = -0.015 - rib * 0.004;
      const ribCategory = rib <= 7 ? 'True Rib (Vertebrosternal)' : rib <= 10 ? 'False Rib (Vertebrochondral)' : 'Floating Rib (Vertebral)';

      for (const side of ['left', 'right'] as const) {
        const sign = side === 'left' ? 1 : -1;
        const suf = side === 'left' ? 'l' : 'r';
        const head: Vec3 = [tPos[0] + sign * 0.016, tPos[1], tPos[2] - 0.006];
        const tail: Vec3 = [
          sign * ribRadiusX,
          tPos[1] + ribDropY,
          tPos[2] + (rib <= 10 ? ribForwardZ * 0.85 : ribForwardZ * 0.35),
        ];
        bones.push(
          makeBone({
            id: `anat_rib_${String(rib).padStart(2, '0')}_${suf}`,
            name: `rib_${String(rib).padStart(2, '0')}_${suf}`,
            anatomicalName: `Costa ${rib} (${side === 'left' ? 'Sinistra' : 'Dextra'}) — ${ribCategory}`,
            animationRigName: 'chest',
            region: 'thorax',
            side,
            parentId: `anat_thoracic_t${rib}`,
            head,
            tail,
            landmarks: [
              {
                name: `Costal Cartilage ${rib} (${side})`,
                description: rib <= 7 ? 'Direct sternal costal cartilage' : rib <= 10 ? 'Indirect costal margin cartilage' : 'Free floating tip',
                pos: tail,
              },
            ],
          })
        );
      }
    }

    // 6. SKULL: CRANIAL (8) + FACIAL (14) + OSSICLES (6) + HYOID (1) = 29
    const ao = axial.atlantoOccipital;
    const cranialCenter: Vec3 = [0, ao[1] + hH * 0.45, ao[2] + 0.005];
    bones.push(
      makeBone({
        id: 'anat_occipital',
        name: 'occipital',
        anatomicalName: 'Os Occipitale',
        animationRigName: 'head',
        region: 'skull',
        side: 'centre',
        parentId: 'anat_cervical_c1',
        head: ao,
        tail: [0, ao[1] + hH * 0.42, ao[2] - 0.068],
      }),
      makeBone({
        id: 'anat_sphenoid',
        name: 'sphenoid',
        anatomicalName: 'Os Sphenoidale',
        animationRigName: 'head',
        region: 'skull',
        side: 'centre',
        parentId: 'anat_occipital',
        head: [0, ao[1] + hH * 0.34, ao[2] + 0.012],
        tail: [0, ao[1] + hH * 0.42, ao[2] + 0.048],
      }),
      makeBone({
        id: 'anat_ethmoid',
        name: 'ethmoid',
        anatomicalName: 'Os Ethmoidale',
        animationRigName: 'head',
        region: 'skull',
        side: 'centre',
        parentId: 'anat_sphenoid',
        head: [0, ao[1] + hH * 0.42, ao[2] + 0.048],
        tail: [0, ao[1] + hH * 0.46, ao[2] + 0.074],
      }),
      makeBone({
        id: 'anat_frontal',
        name: 'frontal',
        anatomicalName: 'Os Frontale',
        animationRigName: 'head',
        region: 'skull',
        side: 'centre',
        parentId: 'anat_sphenoid',
        head: [0, ao[1] + hH * 0.56, ao[2] + 0.065],
        tail: axial.skullTop,
      }),
      makeBone({
        id: 'anat_vomer',
        name: 'vomer',
        anatomicalName: 'Vomer',
        animationRigName: 'head',
        region: 'skull',
        side: 'centre',
        parentId: 'anat_ethmoid',
        head: [0, ao[1] + hH * 0.32, ao[2] + 0.055],
        tail: [0, ao[1] + hH * 0.28, ao[2] + 0.082],
      }),
      makeBone({
        id: 'anat_mandible',
        name: 'mandible',
        anatomicalName: 'Mandibula',
        animationRigName: 'jaw',
        region: 'skull',
        side: 'centre',
        parentId: 'anat_occipital',
        head: axial.jawPivot,
        tail: axial.jawTip,
      }),
      makeBone({
        id: 'anat_hyoid',
        name: 'hyoid',
        anatomicalName: 'Os Hyoideum',
        animationRigName: 'neck_02',
        region: 'hyoid_ossicles',
        side: 'centre',
        parentId: 'anat_cervical_c3',
        head: [0, ao[1] - 0.028, ao[2] + 0.036],
        tail: [0, ao[1] - 0.022, ao[2] + 0.055],
      })
    );

    // Paired Cranial (Parietal, Temporal), Facial (Nasal, Maxilla, Lacrimal, Zygomatic, Palatine, Inferior Nasal Concha), Ossicles (Malleus, Incus, Stapes)
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const suf = side === 'left' ? 'l' : 'r';
      bones.push(
        makeBone({
          id: `anat_parietal_${suf}`,
          name: `parietal_${suf}`,
          anatomicalName: `Os Parietale (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: 'anat_occipital',
          head: [sign * 0.042, cranialCenter[1] + hH * 0.16, cranialCenter[2] - 0.015],
          tail: [sign * 0.022, axial.skullTop[1] - 0.01, cranialCenter[2] + 0.01],
        }),
        makeBone({
          id: `anat_temporal_${suf}`,
          name: `temporal_${suf}`,
          anatomicalName: `Os Temporale (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: 'anat_occipital',
          head: [sign * 0.058, ao[1] + hH * 0.25, ao[2] + 0.005],
          tail: [sign * 0.064, ao[1] + hH * 0.36, ao[2] + 0.025],
        }),
        makeBone({
          id: `anat_nasal_${suf}`,
          name: `nasal_${suf}`,
          anatomicalName: `Os Nasale (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: 'anat_frontal',
          head: [sign * 0.007, ao[1] + hH * 0.45, ao[2] + 0.082],
          tail: [sign * 0.007, ao[1] + hH * 0.37, ao[2] + 0.098],
        }),
        makeBone({
          id: `anat_maxilla_${suf}`,
          name: `maxilla_${suf}`,
          anatomicalName: `Maxilla (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: 'anat_sphenoid',
          head: [sign * 0.024, ao[1] + hH * 0.32, ao[2] + 0.065],
          tail: [sign * 0.018, ao[1] + hH * 0.22, ao[2] + 0.09],
        }),
        makeBone({
          id: `anat_lacrimal_${suf}`,
          name: `lacrimal_${suf}`,
          anatomicalName: `Os Lacrimale (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: 'anat_ethmoid',
          head: [sign * 0.016, ao[1] + hH * 0.42, ao[2] + 0.072],
          tail: [sign * 0.018, ao[1] + hH * 0.38, ao[2] + 0.08],
        }),
        makeBone({
          id: `anat_zygomatic_${suf}`,
          name: `zygomatic_${suf}`,
          anatomicalName: `Os Zygomaticum (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: `anat_temporal_${suf}`,
          head: [sign * 0.056, ao[1] + hH * 0.32, ao[2] + 0.048],
          tail: [sign * 0.044, ao[1] + hH * 0.34, ao[2] + 0.078],
        }),
        makeBone({
          id: `anat_palatine_${suf}`,
          name: `palatine_${suf}`,
          anatomicalName: `Os Palatinum (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: `anat_maxilla_${suf}`,
          head: [sign * 0.012, ao[1] + hH * 0.26, ao[2] + 0.052],
          tail: [sign * 0.012, ao[1] + hH * 0.24, ao[2] + 0.072],
        }),
        makeBone({
          id: `anat_nasal_concha_${suf}`,
          name: `inferior_nasal_concha_${suf}`,
          anatomicalName: `Concha Nasalis Inferior (${side})`,
          animationRigName: 'head',
          region: 'skull',
          side,
          parentId: `anat_maxilla_${suf}`,
          head: [sign * 0.011, ao[1] + hH * 0.31, ao[2] + 0.068],
          tail: [sign * 0.011, ao[1] + hH * 0.29, ao[2] + 0.084],
        }),
        makeBone({
          id: `anat_malleus_${suf}`,
          name: `malleus_${suf}`,
          anatomicalName: `Malleus (${side})`,
          animationRigName: 'head',
          region: 'hyoid_ossicles',
          side,
          parentId: `anat_temporal_${suf}`,
          head: [sign * 0.048, ao[1] + hH * 0.27, ao[2] + 0.008],
          tail: [sign * 0.045, ao[1] + hH * 0.27, ao[2] + 0.012],
        }),
        makeBone({
          id: `anat_incus_${suf}`,
          name: `incus_${suf}`,
          anatomicalName: `Incus (${side})`,
          animationRigName: 'head',
          region: 'hyoid_ossicles',
          side,
          parentId: `anat_malleus_${suf}`,
          head: [sign * 0.045, ao[1] + hH * 0.27, ao[2] + 0.012],
          tail: [sign * 0.042, ao[1] + hH * 0.27, ao[2] + 0.014],
        }),
        makeBone({
          id: `anat_stapes_${suf}`,
          name: `stapes_${suf}`,
          anatomicalName: `Stapes (${side})`,
          animationRigName: 'head',
          region: 'hyoid_ossicles',
          side,
          parentId: `anat_incus_${suf}`,
          head: [sign * 0.042, ao[1] + hH * 0.27, ao[2] + 0.014],
          tail: [sign * 0.039, ao[1] + hH * 0.27, ao[2] + 0.014],
        })
      );
    }

    // 7. APPENDICULAR SKELETON: PECTORAL GIRDLE + UPPER LIMBS + PELVIC GIRDLE + LOWER LIMBS
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const suf = side === 'left' ? 'l' : 'r';
      const limb = side === 'left' ? left : right;

      // Pectoral Girdle (2 per side)
      bones.push(
        makeBone({
          id: `anat_clavicle_${suf}`,
          name: `clavicle_${suf}`,
          anatomicalName: `Clavicula (${side})`,
          animationRigName: `clavicle_${suf}`,
          region: 'pectoral_girdle',
          side,
          parentId: 'anat_sternum',
          head: limb.clavicleHead,
          tail: limb.clavicleTail,
        }),
        makeBone({
          id: `anat_scapula_${suf}`,
          name: `scapula_${suf}`,
          anatomicalName: `Scapula (${side})`,
          animationRigName: `clavicle_${suf}`,
          region: 'pectoral_girdle',
          side,
          parentId: `anat_clavicle_${suf}`,
          head: limb.clavicleTail,
          tail: limb.scapulaInferior,
          landmarks: [
            { name: `Acromion (${side})`, description: 'Lateral acromial process', pos: limb.clavicleTail },
            { name: `Glenoid Cavity (${side})`, description: 'Articular socket for humeral head', pos: limb.shoulder },
            { name: `Inferior Angle (${side})`, description: 'Inferior scapular apex', pos: limb.scapulaInferior },
          ],
        })
      );

      // Upper Limb (30 per side: Humerus, Radius, Ulna, 8 Carpals, 5 Metacarpals, 14 Phalanges)
      const forearmVec = vec3Sub(limb.wrist, limb.elbow);
      const forearmDirLen = Math.max(0.01, Math.hypot(forearmVec[0], forearmVec[1], forearmVec[2]));
      const forearmUnit: Vec3 = [forearmVec[0] / forearmDirLen, forearmVec[1] / forearmDirLen, forearmVec[2] / forearmDirLen];
      const handVec = vec3Sub(limb.handEnd, limb.wrist);
      const handLen = Math.max(0.06, Math.hypot(handVec[0], handVec[1], handVec[2]));

      // Anatomical offset between Radius (lateral/thumb side) and Ulna (medial/pinky side)
      const radialOffset: Vec3 = [0, 0, 0.012];
      const ulnarOffset: Vec3 = [0, 0, -0.012];

      bones.push(
        makeBone({
          id: `anat_humerus_${suf}`,
          name: `humerus_${suf}`,
          anatomicalName: `Humerus (${side})`,
          animationRigName: `upper_arm_${suf}`,
          region: 'upper_limb',
          side,
          parentId: `anat_scapula_${suf}`,
          head: limb.shoulder,
          tail: limb.elbow,
        }),
        makeBone({
          id: `anat_radius_${suf}`,
          name: `radius_${suf}`,
          anatomicalName: `Radius (${side})`,
          animationRigName: `forearm_${suf}`,
          region: 'upper_limb',
          side,
          parentId: `anat_humerus_${suf}`,
          head: vec3Add(limb.elbow, radialOffset),
          tail: vec3Add(limb.wrist, radialOffset),
        }),
        makeBone({
          id: `anat_ulna_${suf}`,
          name: `ulna_${suf}`,
          anatomicalName: `Ulna (${side})`,
          animationRigName: `forearm_${suf}`,
          region: 'upper_limb',
          side,
          parentId: `anat_humerus_${suf}`,
          head: vec3Add(limb.elbow, ulnarOffset),
          tail: vec3Add(limb.wrist, ulnarOffset),
        })
      );

      // 8 Carpals
      const carpalNames = [
        ['scaphoid', 'Os Scaphoideum', 0.012, 0.01],
        ['lunate', 'Os Lunatum', 0.012, 0.0],
        ['triquetrum', 'Os Triquetrum', 0.012, -0.01],
        ['pisiform', 'Os Pisiforme', 0.014, -0.014],
        ['trapezium', 'Os Trapezium', 0.026, 0.014],
        ['trapezoid', 'Os Trapezoideum', 0.026, 0.006],
        ['capitate', 'Os Capitatum', 0.026, -0.002],
        ['hamate', 'Os Hamatum', 0.026, -0.011],
      ] as const;

      for (const [cKey, cAnat, distFactor, latOffset] of carpalNames) {
        const cHead = vec3Add(limb.wrist, [forearmUnit[0] * distFactor, forearmUnit[1] * distFactor, forearmUnit[2] * distFactor + latOffset]);
        const cTail = vec3Add(cHead, [forearmUnit[0] * 0.01, forearmUnit[1] * 0.01, forearmUnit[2] * 0.01]);
        bones.push(
          makeBone({
            id: `anat_carpal_${cKey}_${suf}`,
            name: `carpal_${cKey}_${suf}`,
            anatomicalName: `${cAnat} (${side})`,
            animationRigName: `hand_${suf}`,
            region: 'hand',
            side,
            parentId: `anat_radius_${suf}`,
            head: cHead,
            tail: cTail,
          })
        );
      }

      // 5 Metacarpals + 14 Phalanges
      const fingerSpecs = [
        { key: 'thumb', mcIdx: 1, carpParent: 'trapezium', latZ: 0.024, lenScale: 0.62, hasIntermediate: false, animPrefix: 'thumb' },
        { key: 'index', mcIdx: 2, carpParent: 'trapezoid', latZ: 0.014, lenScale: 0.92, hasIntermediate: true, animPrefix: 'index' },
        { key: 'middle', mcIdx: 3, carpParent: 'capitate', latZ: 0.004, lenScale: 1.0, hasIntermediate: true, animPrefix: 'middle' },
        { key: 'ring', mcIdx: 4, carpParent: 'hamate', latZ: -0.007, lenScale: 0.93, hasIntermediate: true, animPrefix: 'ring' },
        { key: 'little', mcIdx: 5, carpParent: 'hamate', latZ: -0.017, lenScale: 0.78, hasIntermediate: true, animPrefix: 'little' },
      ] as const;

      for (const f of fingerSpecs) {
        const mcStart = vec3Add(limb.wrist, [
          forearmUnit[0] * (handLen * 0.16),
          forearmUnit[1] * (handLen * 0.16),
          forearmUnit[2] * (handLen * 0.16) + f.latZ,
        ]);
        const mcLen = handLen * 0.36 * f.lenScale;
        const mcEnd = vec3Add(mcStart, [
          forearmUnit[0] * mcLen,
          forearmUnit[1] * mcLen,
          forearmUnit[2] * mcLen + (f.key === 'thumb' ? 0.012 : 0),
        ]);
        const mcId = `anat_metacarpal_${f.mcIdx}_${suf}`;
        bones.push(
          makeBone({
            id: mcId,
            name: `metacarpal_${f.mcIdx}_${suf}`,
            anatomicalName: `Os Metacarpale ${f.mcIdx} (${side})`,
            animationRigName: `hand_${suf}`,
            region: 'hand',
            side,
            parentId: `anat_carpal_${f.carpParent}_${suf}`,
            head: mcStart,
            tail: mcEnd,
          })
        );

        const proxLen = handLen * 0.24 * f.lenScale;
        const proxEnd = vec3Add(mcEnd, [forearmUnit[0] * proxLen, forearmUnit[1] * proxLen, forearmUnit[2] * proxLen]);
        const proxId = `anat_phalanx_${f.key}_proximal_${suf}`;
        bones.push(
          makeBone({
            id: proxId,
            name: `phalanx_${f.key}_proximal_${suf}`,
            anatomicalName: `Phalanx Proximalis Digiti ${f.mcIdx} (${side})`,
            animationRigName: `${f.animPrefix}_01_${suf}`,
            region: 'hand',
            side,
            parentId: mcId,
            head: mcEnd,
            tail: proxEnd,
          })
        );

        if (f.hasIntermediate) {
          const midLen = handLen * 0.16 * f.lenScale;
          const midEnd = vec3Add(proxEnd, [forearmUnit[0] * midLen, forearmUnit[1] * midLen, forearmUnit[2] * midLen]);
          const midId = `anat_phalanx_${f.key}_intermediate_${suf}`;
          bones.push(
            makeBone({
              id: midId,
              name: `phalanx_${f.key}_intermediate_${suf}`,
              anatomicalName: `Phalanx Media Digiti ${f.mcIdx} (${side})`,
              animationRigName: `${f.animPrefix}_02_${suf}`,
              region: 'hand',
              side,
              parentId: proxId,
              head: proxEnd,
              tail: midEnd,
            })
          );

          const distLen = handLen * 0.12 * f.lenScale;
          const distEnd = vec3Add(midEnd, [forearmUnit[0] * distLen, forearmUnit[1] * distLen, forearmUnit[2] * distLen]);
          bones.push(
            makeBone({
              id: `anat_phalanx_${f.key}_distal_${suf}`,
              name: `phalanx_${f.key}_distal_${suf}`,
              anatomicalName: `Phalanx Distalis Digiti ${f.mcIdx} (${side})`,
              animationRigName: `${f.animPrefix}_03_${suf}`,
              region: 'hand',
              side,
              parentId: midId,
              head: midEnd,
              tail: distEnd,
            })
          );
        } else {
          // Thumb has 2 phalanges (proximal + distal)
          const distLen = handLen * 0.18 * f.lenScale;
          const distEnd = vec3Add(proxEnd, [forearmUnit[0] * distLen, forearmUnit[1] * distLen, forearmUnit[2] * distLen]);
          bones.push(
            makeBone({
              id: `anat_phalanx_${f.key}_distal_${suf}`,
              name: `phalanx_${f.key}_distal_${suf}`,
              anatomicalName: `Phalanx Distalis Pollicis (${side})`,
              animationRigName: `${f.animPrefix}_02_${suf}`,
              region: 'hand',
              side,
              parentId: proxId,
              head: proxEnd,
              tail: distEnd,
            })
          );
        }
      }

      // Pelvic Girdle: Os Coxae (1 per side, with Ilium, Ischium, Pubis fused parts preserved)
      const osCoxaeId = `anat_os_coxae_${suf}`;
      bones.push(
        makeBone({
          id: osCoxaeId,
          name: `hip_bone_${suf}`,
          anatomicalName: `Os Coxae (${side} — Ilium, Ischium, Pubis fused)`,
          animationRigName: 'pelvis',
          region: 'pelvis',
          side,
          parentId: 'anat_sacrum',
          head: [sign * proportions.pelvisWidthMeters * 0.25, axial.sacrumHead[1], axial.sacrumHead[2]],
          tail: limb.hip,
          fusedParts: [
            { id: `ilium_${suf}`, name: `Ilium (${side})`, anatomicalName: `Os Ilium (${side})`, description: 'Iliac crest and wing', relativeCenterOffset: [sign * 0.04, 0.05, 0.01] },
            { id: `ischium_${suf}`, name: `Ischium (${side})`, anatomicalName: `Os Ischii (${side})`, description: 'Ischial tuberosity', relativeCenterOffset: [sign * 0.01, -0.05, -0.02] },
            { id: `pubis_${suf}`, name: `Pubis (${side})`, anatomicalName: `Os Pubis (${side})`, description: 'Pubic symphysis articulation', relativeCenterOffset: [-sign * 0.04, -0.03, 0.05] },
          ],
          landmarks: [
            { name: `ASIS (${side})`, description: 'Anterior Superior Iliac Spine', pos: [sign * proportions.pelvisWidthMeters * 0.52, axial.pelvisCenter[1] + 0.045, 0.07] },
            { name: `Acetabulum (${side})`, description: 'Hip socket', pos: limb.hip },
            { name: `Pubic Tubercle (${side})`, description: 'Anterior pelvic landmark', pos: [sign * 0.018, limb.hip[1] - 0.01, 0.075] },
          ],
        })
      );

      // Lower Limb (30 per side: Femur, Patella, Tibia, Fibula, 7 Tarsals, 5 Metatarsals, 14 Toe Phalanges)
      bones.push(
        makeBone({
          id: `anat_femur_${suf}`,
          name: `femur_${suf}`,
          anatomicalName: `Femur (${side})`,
          animationRigName: `thigh_${suf}`,
          region: 'lower_limb',
          side,
          parentId: osCoxaeId,
          head: limb.hip,
          tail: limb.knee,
        }),
        makeBone({
          id: `anat_patella_${suf}`,
          name: `patella_${suf}`,
          anatomicalName: `Patella (${side})`,
          animationRigName: `thigh_${suf}`,
          region: 'lower_limb',
          side,
          parentId: `anat_femur_${suf}`,
          head: limb.patellaPos,
          tail: [limb.patellaPos[0], limb.patellaPos[1] - 0.028, limb.patellaPos[2]],
        }),
        makeBone({
          id: `anat_tibia_${suf}`,
          name: `tibia_${suf}`,
          anatomicalName: `Tibia (${side})`,
          animationRigName: `shin_${suf}`,
          region: 'lower_limb',
          side,
          parentId: `anat_femur_${suf}`,
          head: limb.knee,
          tail: limb.ankle,
        }),
        makeBone({
          id: `anat_fibula_${suf}`,
          name: `fibula_${suf}`,
          anatomicalName: `Fibula (${side})`,
          animationRigName: `shin_${suf}`,
          region: 'lower_limb',
          side,
          parentId: `anat_tibia_${suf}`,
          head: [limb.knee[0] + sign * 0.024, limb.knee[1] - 0.025, limb.knee[2] - 0.012],
          tail: [limb.ankle[0] + sign * 0.022, limb.ankle[1] - 0.008, limb.ankle[2] - 0.01],
        })
      );

      // 7 Tarsals
      const tarsals = [
        ['talus', 'Talus', limb.ankle, [limb.ankle[0], limb.ankle[1] - 0.018, limb.ankle[2] + 0.028], `anat_tibia_${suf}`],
        ['calcaneus', 'Calcaneus', [limb.ankle[0], limb.ankle[1] - 0.02, limb.ankle[2]], limb.heel, `anat_tarsal_talus_${suf}`],
        ['navicular', 'Os Naviculare', [limb.ankle[0] - sign * 0.01, 0.032, 0.035], [limb.ankle[0] - sign * 0.01, 0.028, 0.055], `anat_tarsal_talus_${suf}`],
        ['cuboid', 'Os Cuboideum', [limb.ankle[0] + sign * 0.016, 0.026, 0.03], [limb.ankle[0] + sign * 0.018, 0.022, 0.06], `anat_tarsal_calcaneus_${suf}`],
        ['medial_cuneiform', 'Os Cuneiforme Mediale', [limb.ankle[0] - sign * 0.016, 0.026, 0.056], [limb.ankle[0] - sign * 0.016, 0.022, 0.08], `anat_tarsal_navicular_${suf}`],
        ['intermediate_cuneiform', 'Os Cuneiforme Intermedium', [limb.ankle[0] - sign * 0.004, 0.026, 0.056], [limb.ankle[0] - sign * 0.004, 0.022, 0.08], `anat_tarsal_navicular_${suf}`],
        ['lateral_cuneiform', 'Os Cuneiforme Laterale', [limb.ankle[0] + sign * 0.007, 0.026, 0.056], [limb.ankle[0] + sign * 0.007, 0.022, 0.08], `anat_tarsal_navicular_${suf}`],
      ] as const;

      for (const [tKey, tAnat, tHead, tTail, tParent] of tarsals) {
        bones.push(
          makeBone({
            id: `anat_tarsal_${tKey}_${suf}`,
            name: `tarsal_${tKey}_${suf}`,
            anatomicalName: `${tAnat} (${side})`,
            animationRigName: `foot_${suf}`,
            region: 'foot',
            side,
            parentId: tParent,
            head: [...tHead] as Vec3,
            tail: [...tTail] as Vec3,
          })
        );
      }

      // 5 Metatarsals + 14 Toe Phalanges
      const toeSpecs = [
        { key: 'hallux', mtIdx: 1, tarsalParent: 'medial_cuneiform', latX: -sign * 0.018, lenScale: 0.92, hasIntermediate: false, animName: `big_toe_01_${suf}` },
        { key: 'toe2', mtIdx: 2, tarsalParent: 'intermediate_cuneiform', latX: -sign * 0.006, lenScale: 1.0, hasIntermediate: true, animName: `index_toe_01_${suf}` },
        { key: 'toe3', mtIdx: 3, tarsalParent: 'lateral_cuneiform', latX: sign * 0.005, lenScale: 0.9, hasIntermediate: true, animName: `middle_toe_01_${suf}` },
        { key: 'toe4', mtIdx: 4, tarsalParent: 'cuboid', latX: sign * 0.015, lenScale: 0.82, hasIntermediate: true, animName: `ring_toe_01_${suf}` },
        { key: 'toe5', mtIdx: 5, tarsalParent: 'cuboid', latX: sign * 0.024, lenScale: 0.72, hasIntermediate: true, animName: `little_toe_01_${suf}` },
      ] as const;

      const fLen = proportions.footLengthMeters;
      for (const t of toeSpecs) {
        const mtStart: Vec3 = [limb.ankle[0] + t.latX, 0.022, fLen * 0.3];
        const mtEnd: Vec3 = [limb.ankle[0] + t.latX, 0.015, fLen * (0.58 * t.lenScale + 0.05)];
        const mtId = `anat_metatarsal_${t.mtIdx}_${suf}`;
        bones.push(
          makeBone({
            id: mtId,
            name: `metatarsal_${t.mtIdx}_${suf}`,
            anatomicalName: `Os Metatarsale ${t.mtIdx} (${side})`,
            animationRigName: `foot_${suf}`,
            region: 'foot',
            side,
            parentId: `anat_tarsal_${t.tarsalParent}_${suf}`,
            head: mtStart,
            tail: mtEnd,
          })
        );

        const proxEnd: Vec3 = [mtEnd[0], 0.013, mtEnd[2] + fLen * 0.1 * t.lenScale];
        const proxId = `anat_toe_phalanx_${t.mtIdx}_proximal_${suf}`;
        bones.push(
          makeBone({
            id: proxId,
            name: `toe_phalanx_${t.mtIdx}_proximal_${suf}`,
            anatomicalName: `Phalanx Proximalis Pedis ${t.mtIdx} (${side})`,
            animationRigName: t.animName,
            region: 'foot',
            side,
            parentId: mtId,
            head: mtEnd,
            tail: proxEnd,
          })
        );

        if (t.hasIntermediate) {
          const midEnd: Vec3 = [proxEnd[0], 0.012, proxEnd[2] + fLen * 0.06 * t.lenScale];
          const midId = `anat_toe_phalanx_${t.mtIdx}_intermediate_${suf}`;
          bones.push(
            makeBone({
              id: midId,
              name: `toe_phalanx_${t.mtIdx}_intermediate_${suf}`,
              anatomicalName: `Phalanx Media Pedis ${t.mtIdx} (${side})`,
              animationRigName: `toe_${suf}`,
              region: 'foot',
              side,
              parentId: proxId,
              head: proxEnd,
              tail: midEnd,
            })
          );

          const distEnd: Vec3 = [midEnd[0], 0.011, midEnd[2] + fLen * 0.05 * t.lenScale];
          bones.push(
            makeBone({
              id: `anat_toe_phalanx_${t.mtIdx}_distal_${suf}`,
              name: `toe_phalanx_${t.mtIdx}_distal_${suf}`,
              anatomicalName: `Phalanx Distalis Pedis ${t.mtIdx} (${side})`,
              animationRigName: `toe_${suf}`,
              region: 'foot',
              side,
              parentId: midId,
              head: midEnd,
              tail: distEnd,
            })
          );
        } else {
          const distEnd: Vec3 = [proxEnd[0], 0.012, proxEnd[2] + fLen * 0.09 * t.lenScale];
          bones.push(
            makeBone({
              id: `anat_toe_phalanx_${t.mtIdx}_distal_${suf}`,
              name: `toe_phalanx_${t.mtIdx}_distal_${suf}`,
              anatomicalName: `Phalanx Distalis Hallucis (${side})`,
              animationRigName: `big_toe_02_${suf}`,
              region: 'foot',
              side,
              parentId: proxId,
              head: proxEnd,
              tail: distEnd,
            })
          );
        }
      }
    }

    return boneOrientationEngine.resolveBoneTransforms(bones);
  }
}

export const anatomicalSkeletonGenerator = new AnatomicalSkeletonGenerator();
