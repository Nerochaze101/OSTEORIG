import { jointConstraintEngine } from './JointConstraintEngine.ts';
import type { AgeAdaptationProfile, BoneRecord, JointRecord } from './types.ts';

function createJointRecord(params: {
  id: string;
  name: string;
  anatomicalName: string;
  constraintKey: string;
  parentBone: BoneRecord;
  childBone: BoneRecord;
  ageProfile: AgeAdaptationProfile;
  isAnimationJoint: boolean;
  mappedRigJointId: string | null;
}): JointRecord {
  const { rotationAxes, rangeOfMotion, spec } =
    jointConstraintEngine.buildRangeOfMotionLayers(params.constraintKey, params.ageProfile);

  const jointRecord: JointRecord = {
    id: params.id,
    name: params.name,
    anatomicalName: params.anatomicalName,
    category: spec.category,
    region: params.childBone.region,
    side: params.childBone.side,
    parentBoneId: params.parentBone.id,
    childBoneId: params.childBone.id,
    position: [...params.childBone.headPosition],
    orientation: [...params.childBone.worldRotation],
    localCoordinateSystem: {
      xAxis: [...params.childBone.orientation.rightVector],
      yAxis: [...params.childBone.orientation.upVector],
      zAxis: [...params.childBone.orientation.forwardVector],
    },
    rotationAxes,
    allowedMovements: spec.allowedMovements,
    rangeOfMotion,
    translationLimits: spec.translationLimits,
    constraintType: spec.constraintType,
    defaultRestAngleDeg: [
      rotationAxes[0]?.restDeg ?? 0,
      rotationAxes[1]?.restDeg ?? 0,
      rotationAxes[2]?.restDeg ?? 0,
    ],
    mappedRigJointId: params.mappedRigJointId,
    isAnimationJoint: params.isAnimationJoint,
    validationStatus: 'unvalidated',
  };

  if (!params.parentBone.associatedJointIds.includes(params.id)) {
    params.parentBone.associatedJointIds.push(params.id);
  }
  if (!params.childBone.associatedJointIds.includes(params.id)) {
    params.childBone.associatedJointIds.push(params.id);
  }

  return jointRecord;
}

/**
 * JointGenerator builds both:
 *  - Anatomical Reference Joints (all major articulations in Neck, Spine, Shoulder, Elbow/Forearm, Wrist/Hand, Pelvis/Hip, Knee, Ankle/Foot)
 *  - Animation Rig Joints (1:1 per articulated rig bone without duplicate joints in one region)
 */
export class JointGenerator {
  generateAnatomicalJoints(
    anatomicalBones: BoneRecord[],
    ageProfile: AgeAdaptationProfile
  ): JointRecord[] {
    const byId = new Map<string, BoneRecord>(anatomicalBones.map((b) => [b.id, b]));
    const joints: JointRecord[] = [];

    const add = (
      id: string,
      name: string,
      anatomicalName: string,
      constraintKey: string,
      parentId: string,
      childId: string,
      mappedRigJointId: string | null
    ) => {
      const parentBone = byId.get(parentId);
      const childBone = byId.get(childId);
      if (!parentBone || !childBone) return;
      joints.push(
        createJointRecord({
          id,
          name,
          anatomicalName,
          constraintKey,
          parentBone,
          childBone,
          ageProfile,
          isAnimationJoint: false,
          mappedRigJointId,
        })
      );
    };

    // Neck: Atlanto-occipital, Atlanto-axial, Cervical IV articulations
    add('jnt_anat_atlanto_occipital', 'atlanto_occipital_joint', 'Articulatio Atlantooccipitalis', 'atlanto_occipital', 'anat_cervical_c1', 'anat_occipital', 'jnt_rig_head');
    add('jnt_anat_atlanto_axial', 'atlanto_axial_joint', 'Articulatio Atlantoaxialis', 'atlanto_axial', 'anat_cervical_c2', 'anat_cervical_c1', 'jnt_rig_neck_02');
    for (let c = 7; c >= 3; c--) {
      add(
        `jnt_anat_cervical_c${c}_c${c - 1}`,
        `cervical_iv_c${c}_c${c - 1}`,
        `Symphyseal Intervertebral Joint C${c}–C${c - 1}`,
        'cervical_iv',
        `anat_cervical_c${c}`,
        `anat_cervical_c${c - 1}`,
        c >= 5 ? 'jnt_rig_neck_01' : 'jnt_rig_neck_02'
      );
    }
    add('jnt_anat_cervicothoracic_t1_c7', 'cervicothoracic_t1_c7', 'Intervertebral Articulation T1–C7', 'cervical_iv', 'anat_thoracic_t1', 'anat_cervical_c7', 'jnt_rig_neck_01');

    // Spine: Thoracic IV, Lumbar IV, Lumbosacral
    for (let t = 12; t >= 2; t--) {
      add(
        `jnt_anat_thoracic_t${t}_t${t - 1}`,
        `thoracic_iv_t${t}_t${t - 1}`,
        `Thoracic Intervertebral Articulation T${t}–T${t - 1}`,
        'thoracic_iv',
        `anat_thoracic_t${t}`,
        `anat_thoracic_t${t - 1}`,
        t >= 9 ? 'jnt_rig_spine_02' : t >= 6 ? 'jnt_rig_spine_03' : 'jnt_rig_chest'
      );
    }
    add('jnt_anat_thoracolumbar_l1_t12', 'thoracolumbar_l1_t12', 'Thoracolumbar Articulation L1–T12', 'lumbar_iv', 'anat_lumbar_l1', 'anat_thoracic_t12', 'jnt_rig_spine_02');
    for (let l = 5; l >= 2; l--) {
      add(
        `jnt_anat_lumbar_l${l}_l${l - 1}`,
        `lumbar_iv_l${l}_l${l - 1}`,
        `Lumbar Intervertebral Articulation L${l}–L${l - 1}`,
        'lumbar_iv',
        `anat_lumbar_l${l}`,
        `anat_lumbar_l${l - 1}`,
        'jnt_rig_spine_01'
      );
    }
    add('jnt_anat_lumbosacral', 'lumbosacral_joint', 'Articulatio Lumbosacralis (L5–S1)', 'lumbosacral', 'anat_sacrum', 'anat_lumbar_l5', 'jnt_rig_spine_01');

    // Pelvis & Side Joints
    for (const side of ['left', 'right'] as const) {
      const suf = side === 'left' ? 'l' : 'r';

      // Shoulder: Sternoclavicular, Acromioclavicular, Scapulothoracic, Glenohumeral
      add(`jnt_anat_sternoclavicular_${suf}`, `sternoclavicular_${suf}`, `Articulatio Sternoclavicularis (${side})`, 'sternoclavicular', 'anat_sternum', `anat_clavicle_${suf}`, `jnt_rig_clavicle_${suf}`);
      add(`jnt_anat_acromioclavicular_${suf}`, `acromioclavicular_${suf}`, `Articulatio Acromioclavicularis (${side})`, 'acromioclavicular', `anat_clavicle_${suf}`, `anat_scapula_${suf}`, `jnt_rig_clavicle_${suf}`);
      add(`jnt_anat_scapulothoracic_${suf}`, `scapulothoracic_${suf}`, `Scapulothoracic Functional Articulation (${side})`, 'scapulothoracic', 'anat_thoracic_t3', `anat_scapula_${suf}`, `jnt_rig_clavicle_${suf}`);
      add(`jnt_anat_glenohumeral_${suf}`, `glenohumeral_${suf}`, `Articulatio Humeri / Glenohumeral Joint (${side})`, 'glenohumeral', `anat_scapula_${suf}`, `anat_humerus_${suf}`, `jnt_rig_upper_arm_${suf}`);

      // Elbow & Forearm: Humeroulnar, Humeroradial, Proximal & Distal Radioulnar
      add(`jnt_anat_humeroulnar_${suf}`, `humeroulnar_${suf}`, `Articulatio Humeroulnaris (${side})`, 'humeroulnar', `anat_humerus_${suf}`, `anat_ulna_${suf}`, `jnt_rig_forearm_${suf}`);
      add(`jnt_anat_humeroradial_${suf}`, `humeroradial_${suf}`, `Articulatio Humeroradialis (${side})`, 'humeroradial', `anat_humerus_${suf}`, `anat_radius_${suf}`, `jnt_rig_forearm_${suf}`);
      add(`jnt_anat_prox_radioulnar_${suf}`, `proximal_radioulnar_${suf}`, `Articulatio Radioulnaris Proximalis (${side})`, 'proximal_radioulnar', `anat_ulna_${suf}`, `anat_radius_${suf}`, `jnt_rig_forearm_${suf}`);
      add(`jnt_anat_dist_radioulnar_${suf}`, `distal_radioulnar_${suf}`, `Articulatio Radioulnaris Distalis (${side})`, 'distal_radioulnar', `anat_ulna_${suf}`, `anat_carpal_lunate_${suf}`, `jnt_rig_hand_${suf}`);

      // Wrist & Hand: Radiocarpal, Midcarpal, CMC, MCP, PIP, DIP, Thumb CMC/MCP/IP
      add(`jnt_anat_radiocarpal_${suf}`, `radiocarpal_${suf}`, `Articulatio Radiocarpalis (${side})`, 'radiocarpal', `anat_radius_${suf}`, `anat_carpal_scaphoid_${suf}`, `jnt_rig_hand_${suf}`);
      add(`jnt_anat_midcarpal_${suf}`, `midcarpal_${suf}`, `Articulatio Mediocarpalis (${side})`, 'midcarpal', `anat_carpal_lunate_${suf}`, `anat_carpal_capitate_${suf}`, `jnt_rig_hand_${suf}`);
      add(`jnt_anat_thumb_cmc_${suf}`, `thumb_cmc_${suf}`, `First Carpometacarpal Saddle Joint (${side})`, 'thumb_cmc', `anat_carpal_trapezium_${suf}`, `anat_metacarpal_1_${suf}`, `jnt_rig_thumb_01_${suf}`);
      add(`jnt_anat_thumb_mcp_${suf}`, `thumb_mcp_${suf}`, `Thumb Metacarpophalangeal Joint (${side})`, 'thumb_mcp', `anat_metacarpal_1_${suf}`, `anat_phalanx_thumb_proximal_${suf}`, `jnt_rig_thumb_01_${suf}`);
      add(`jnt_anat_thumb_ip_${suf}`, `thumb_ip_${suf}`, `Thumb Interphalangeal Joint (${side})`, 'thumb_ip', `anat_phalanx_thumb_proximal_${suf}`, `anat_phalanx_thumb_distal_${suf}`, `jnt_rig_thumb_02_${suf}`);

      const fingers = [
        ['index', 2, 'trapezoid'],
        ['middle', 3, 'capitate'],
        ['ring', 4, 'hamate'],
        ['little', 5, 'hamate'],
      ] as const;
      for (const [fKey, mcIdx, carp] of fingers) {
        add(`jnt_anat_cmc_${mcIdx}_${suf}`, `cmc_${mcIdx}_${suf}`, `Carpometacarpal Joint ${mcIdx} (${side})`, 'midcarpal', `anat_carpal_${carp}_${suf}`, `anat_metacarpal_${mcIdx}_${suf}`, `jnt_rig_hand_${suf}`);
        add(`jnt_anat_mcp_${fKey}_${suf}`, `mcp_${fKey}_${suf}`, `Metacarpophalangeal Joint ${fKey} (${side})`, 'mcp_finger', `anat_metacarpal_${mcIdx}_${suf}`, `anat_phalanx_${fKey}_proximal_${suf}`, `jnt_rig_${fKey}_01_${suf}`);
        add(`jnt_anat_pip_${fKey}_${suf}`, `pip_${fKey}_${suf}`, `Proximal Interphalangeal Joint ${fKey} (${side})`, 'pip_finger', `anat_phalanx_${fKey}_proximal_${suf}`, `anat_phalanx_${fKey}_intermediate_${suf}`, `jnt_rig_${fKey}_02_${suf}`);
        add(`jnt_anat_dip_${fKey}_${suf}`, `dip_${fKey}_${suf}`, `Distal Interphalangeal Joint ${fKey} (${side})`, 'dip_finger', `anat_phalanx_${fKey}_intermediate_${suf}`, `anat_phalanx_${fKey}_distal_${suf}`, `jnt_rig_${fKey}_03_${suf}`);
      }

      // Pelvis & Hip
      add(`jnt_anat_sacroiliac_${suf}`, `sacroiliac_${suf}`, `Articulatio Sacroiliaca (${side})`, 'sacroiliac', 'anat_sacrum', `anat_os_coxae_${suf}`, 'jnt_rig_pelvis');
      add(`jnt_anat_hip_${suf}`, `${side}_hip_joint`, `Articulatio Coxae (${side} Hip Joint)`, 'hip', `anat_os_coxae_${suf}`, `anat_femur_${suf}`, `jnt_rig_thigh_${suf}`);

      // Knee: Tibiofemoral & Patellofemoral
      add(`jnt_anat_tibiofemoral_${suf}`, `tibiofemoral_${suf}`, `Articulatio Genus / Tibiofemoral Joint (${side})`, 'tibiofemoral', `anat_femur_${suf}`, `anat_tibia_${suf}`, `jnt_rig_shin_${suf}`);
      add(`jnt_anat_patellofemoral_${suf}`, `patellofemoral_${suf}`, `Patellofemoral Articulation (${side})`, 'patellofemoral', `anat_femur_${suf}`, `anat_patella_${suf}`, `jnt_rig_shin_${suf}`);

      // Ankle & Foot: Talocrural, Subtalar, Midfoot, Tarsometatarsal, MTP, IP toes
      add(`jnt_anat_talocrural_${suf}`, `talocrural_${suf}`, `Articulatio Talocruralis / Ankle Joint (${side})`, 'talocrural', `anat_tibia_${suf}`, `anat_tarsal_talus_${suf}`, `jnt_rig_foot_${suf}`);
      add(`jnt_anat_subtalar_${suf}`, `subtalar_${suf}`, `Articulatio Subtalaris (${side})`, 'subtalar', `anat_tarsal_talus_${suf}`, `anat_tarsal_calcaneus_${suf}`, `jnt_rig_foot_${suf}`);
      add(`jnt_anat_midfoot_${suf}`, `midfoot_${suf}`, `Transverse Tarsal / Midfoot Articulation (${side})`, 'midfoot', `anat_tarsal_talus_${suf}`, `anat_tarsal_navicular_${suf}`, `jnt_rig_foot_${suf}`);
      add(`jnt_anat_tmt_1_${suf}`, `tarsometatarsal_1_${suf}`, `First Tarsometatarsal Joint (${side})`, 'tarsometatarsal', `anat_tarsal_medial_cuneiform_${suf}`, `anat_metatarsal_1_${suf}`, `jnt_rig_foot_${suf}`);
      add(`jnt_anat_mtp_1_${suf}`, `metatarsophalangeal_1_${suf}`, `First Metatarsophalangeal Joint (${side})`, 'mtp_toe', `anat_metatarsal_1_${suf}`, `anat_toe_phalanx_1_proximal_${suf}`, `jnt_rig_toe_${suf}`);
      add(`jnt_anat_ip_toe_1_${suf}`, `interphalangeal_toe_1_${suf}`, `Hallux Interphalangeal Joint (${side})`, 'ip_toe', `anat_toe_phalanx_1_proximal_${suf}`, `anat_toe_phalanx_1_distal_${suf}`, `jnt_rig_toe_${suf}`);

      for (let tIdx = 2; tIdx <= 5; tIdx++) {
        const tarsalParent = tIdx === 2 ? 'intermediate_cuneiform' : tIdx === 3 ? 'lateral_cuneiform' : 'cuboid';
        add(`jnt_anat_tmt_${tIdx}_${suf}`, `tarsometatarsal_${tIdx}_${suf}`, `Tarsometatarsal Joint ${tIdx} (${side})`, 'tarsometatarsal', `anat_tarsal_${tarsalParent}_${suf}`, `anat_metatarsal_${tIdx}_${suf}`, `jnt_rig_foot_${suf}`);
        add(`jnt_anat_mtp_${tIdx}_${suf}`, `metatarsophalangeal_${tIdx}_${suf}`, `Metatarsophalangeal Joint ${tIdx} (${side})`, 'mtp_toe', `anat_metatarsal_${tIdx}_${suf}`, `anat_toe_phalanx_${tIdx}_proximal_${suf}`, `jnt_rig_toe_${suf}`);
        add(`jnt_anat_pip_toe_${tIdx}_${suf}`, `pip_toe_${tIdx}_${suf}`, `Proximal Toe Interphalangeal Joint ${tIdx} (${side})`, 'ip_toe', `anat_toe_phalanx_${tIdx}_proximal_${suf}`, `anat_toe_phalanx_${tIdx}_intermediate_${suf}`, `jnt_rig_toe_${suf}`);
      }
    }

    // Pubic symphysis (connects left & right os coxae anatomically)
    add('jnt_anat_pubic_symphysis', 'pubic_symphysis', 'Symphysis Pubica', 'pubic_symphysis', 'anat_os_coxae_l', 'anat_os_coxae_r', 'jnt_rig_pelvis');

    return joints;
  }

  /**
   * Generates clean, non-duplicate joints for the animation-ready skeleton (1 joint per articulated rig bone).
   */
  generateAnimationJoints(
    animationBones: BoneRecord[],
    ageProfile: AgeAdaptationProfile
  ): JointRecord[] {
    const byId = new Map<string, BoneRecord>(animationBones.map((b) => [b.id, b]));
    const joints: JointRecord[] = [];

    const resolveConstraintKey = (boneId: string): string => {
      if (boneId === 'pelvis') return 'lumbosacral';
      if (boneId === 'spine_01' || boneId === 'spine_02') return 'spine_lumbar';
      if (boneId === 'spine_03' || boneId === 'spine_04' || boneId === 'chest') return 'spine_thoracic';
      if (boneId === 'neck_01') return 'neck';
      if (boneId === 'neck_02') return 'atlanto_axial';
      if (boneId === 'head') return 'atlanto_occipital';
      if (boneId === 'jaw') return 'jaw';
      if (boneId.startsWith('clavicle_')) return 'sternoclavicular';
      if (boneId.startsWith('upper_arm_')) return 'glenohumeral';
      if (boneId.startsWith('forearm_')) return 'elbow';
      if (boneId.startsWith('hand_')) return 'radiocarpal';
      if (boneId.startsWith('thumb_01_')) return 'thumb_cmc';
      if (boneId.startsWith('thumb_02_')) return 'thumb_ip';
      if (/_01_(l|r)$/.test(boneId) && !boneId.includes('toe')) return 'mcp_finger';
      if (/_02_(l|r)$/.test(boneId) && !boneId.includes('toe')) return 'pip_finger';
      if (/_03_(l|r)$/.test(boneId) && !boneId.includes('toe')) return 'dip_finger';
      if (boneId.startsWith('thigh_')) return 'hip';
      if (boneId.startsWith('shin_')) return 'knee';
      if (boneId.startsWith('foot_')) return 'ankle';
      if (boneId.startsWith('toe_')) return 'mtp_toe';
      if (boneId.includes('toe_01_')) return 'mtp_toe';
      if (boneId.includes('toe_02_')) return 'ip_toe';
      return 'hinge_1dof';
    };

    for (const child of animationBones) {
      if (!child.parentId || child.id === 'root') continue;
      const parent = byId.get(child.parentId);
      if (!parent) continue;

      const constraintKey = resolveConstraintKey(child.id);
      const jntId = `jnt_rig_${child.id}`;
      joints.push(
        createJointRecord({
          id: jntId,
          name: `${child.id}_joint`,
          anatomicalName: `${child.anatomicalName} Articulation`,
          constraintKey,
          parentBone: parent,
          childBone: child,
          ageProfile,
          isAnimationJoint: true,
          mappedRigJointId: jntId,
        })
      );
    }

    return joints;
  }
}

export const jointGenerator = new JointGenerator();
