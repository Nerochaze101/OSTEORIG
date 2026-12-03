import { z } from 'zod';

export const AgeGroupSchema = z.enum([
  'infant',
  'toddler',
  'child',
  'adolescent',
  'young_adult',
  'adult',
  'middle_aged_adult',
  'elderly_adult',
]);

export const SexProfileSchema = z.enum(['neutral', 'masculine', 'feminine']);
export const BuildProfileSchema = z.enum(['slim', 'average', 'athletic', 'stocky']);
export const RestPoseSchema = z.enum(['A_POSE', 'T_POSE']);
export const SkeletonTypeSchema = z.enum(['animation_ready', 'anatomical_reference', 'dual']);
export const ExportFormatSchema = z.enum(['glb', 'gltf', 'json']);

export const CharacterSpecSchema = z
  .object({
    age: z.number().min(0).max(120).optional(),
    age_group: AgeGroupSchema.optional(),
    sex_profile: SexProfileSchema.optional(),
    height_cm: z.number().min(45).max(250).optional(),
    height_m: z.number().min(0.45).max(2.5).optional(),
    build: BuildProfileSchema.optional(),
    proportions: z
      .object({
        head_to_body_ratio: z.number().min(0.1).max(0.3).optional(),
        shoulder_width_cm: z.number().min(12).max(80).optional(),
        pelvis_width_cm: z.number().min(10).max(65).optional(),
        torso_length_cm: z.number().min(15).max(95).optional(),
        arm_length_cm: z.number().min(20).max(120).optional(),
        forearm_length_cm: z.number().min(8).max(50).optional(),
        hand_length_cm: z.number().min(5).max(32).optional(),
        leg_length_cm: z.number().min(15).max(145).optional(),
        thigh_length_cm: z.number().min(8).max(75).optional(),
        lower_leg_length_cm: z.number().min(8).max(75).optional(),
        foot_length_cm: z.number().min(7).max(40).optional(),
        neck_length_cm: z.number().min(2).max(25).optional(),
        asymmetry: z
          .object({
            enabled: z.boolean(),
            left_arm_scale: z.number().min(0.5).max(1.5).optional(),
            right_arm_scale: z.number().min(0.5).max(1.5).optional(),
            left_leg_scale: z.number().min(0.5).max(1.5).optional(),
            right_leg_scale: z.number().min(0.5).max(1.5).optional(),
            shoulder_height_delta_cm: z.number().min(-10).max(10).optional(),
            notes: z.string().max(240).optional(),
          })
          .optional(),
      })
      .optional(),
    posture: z
      .object({
        type: z
          .enum([
            'erect',
            'athletic_ready',
            'slightly_hunched',
            'kyphotic',
            'relaxed',
            'pediatric_neutral',
          ])
          .optional(),
        forward_head: z.boolean().optional(),
        thoracic_kyphosis: z.enum(['normal', 'reduced', 'increased', 'pronounced']).optional(),
        lumbar_lordosis: z.enum(['normal', 'flattened', 'increased']).optional(),
        pelvis_tilt_deg: z.number().min(-25).max(35).optional(),
      })
      .optional(),
    mobility: z
      .object({
        hip_extension: z.enum(['normal', 'moderately_reduced', 'reduced', 'severely_reduced']).optional(),
        shoulder_mobility: z.enum(['normal', 'moderately_reduced', 'reduced', 'severely_reduced']).optional(),
        spine_mobility: z.enum(['normal', 'moderately_reduced', 'reduced']).optional(),
        global_rom_scale: z.number().min(0.2).max(1.2).optional(),
      })
      .optional(),
  })
  .strict();

export const GenerationOptionsSchema = z
  .object({
    include_fingers: z.boolean().optional(),
    include_toes: z.boolean().optional(),
    include_facial_bones: z.boolean().optional(),
    include_detailed_spine: z.boolean().optional(),
    include_joint_constraints: z.boolean().optional(),
    rest_pose: RestPoseSchema.optional(),
    export_formats: z.array(ExportFormatSchema).min(1).optional(),
    async: z.boolean().optional(),
  })
  .strict();

export const GenerateSkeletonRequestSchema = z
  .object({
    request_id: z.string().min(1).max(80).optional(),
    skeleton_type: SkeletonTypeSchema.optional(),
    template: z.string().min(1).max(64).optional(),
    character: CharacterSpecSchema.optional(),
    options: GenerationOptionsSchema.optional(),
  })
  .strict();

export const AdaptSkeletonRequestSchema = z
  .object({
    source_skeleton_id: z.string().regex(/^skel_[a-zA-Z0-9_-]+$/),
    request_id: z.string().min(1).max(80).optional(),
    character: CharacterSpecSchema.optional(),
    options: GenerationOptionsSchema.optional(),
  })
  .strict();

export const ModifyBoneRequestSchema = z
  .object({
    skeleton_id: z.string().regex(/^skel_[a-zA-Z0-9_-]+$/),
    bone_id: z.string().min(1).max(80),
    skeleton_layer: z.enum(['animation', 'anatomical']).default('animation'),
    head_offset_m: z.tuple([z.number().min(-0.5).max(0.5), z.number().min(-0.5).max(0.5), z.number().min(-0.5).max(0.5)]).optional(),
    tail_offset_m: z.tuple([z.number().min(-0.5).max(0.5), z.number().min(-0.5).max(0.5), z.number().min(-0.5).max(0.5)]).optional(),
    is_deforming: z.boolean().optional(),
  })
  .strict();

export const ModifyJointRequestSchema = z
  .object({
    skeleton_id: z.string().regex(/^skel_[a-zA-Z0-9_-]+$/),
    joint_id: z.string().min(1).max(80),
    skeleton_layer: z.enum(['animation', 'anatomical']).default('animation'),
    axis: z.enum(['X', 'Y', 'Z']),
    min_deg: z.number().min(-180).max(180),
    max_deg: z.number().min(-180).max(180),
    rest_deg: z.number().min(-180).max(180).optional(),
  })
  .strict()
  .refine((d) => d.min_deg <= d.max_deg, {
    message: 'min_deg must be less than or equal to max_deg',
  });
