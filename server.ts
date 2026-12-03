import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { ZodError } from 'zod';
import { MCP_TOOL_CATALOG, mcpToolAPI } from './src/engine/MCPToolAPI.ts';
import {
  AdaptSkeletonRequestSchema,
  GenerateSkeletonRequestSchema,
  ModifyBoneRequestSchema,
  ModifyJointRequestSchema,
  RestPoseSchema,
} from './src/engine/schemas.ts';
import { skeletonExporter } from './src/engine/SkeletonExporter.ts';
import { skeletonPipeline } from './src/engine/SkeletonPipeline.ts';
import { skeletonTemplateManager } from './src/engine/SkeletonTemplateManager.ts';
import { bodyGenerationService } from './src/engine/body/BodyGenerationService.ts';
import { bodyMeshExporter } from './src/engine/body/BodyMeshExporter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function safeId(raw: string, prefix: 'skel_' | 'job_'): string {
  const regex = prefix === 'skel_' ? /^skel_[a-zA-Z0-9_-]+$/ : /^job_[a-zA-Z0-9_-]+$/;
  if (!regex.test(raw)) {
    throw new Error(`Invalid identifier format '${raw}'.`);
  }
  return raw;
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  let defaultSkeletonId: string | null = null;
  const ensureDefaultSkeleton = (): string => {
    if (defaultSkeletonId) return defaultSkeletonId;
    const initialSkeleton = skeletonPipeline.generateSkeleton({
      request_id: 'initial_elderly_reference',
      skeleton_type: 'dual',
      template: 'elderly_adult',
      character: {
        age: 75,
        sex_profile: 'masculine',
        height_cm: 175,
        build: 'slim',
        posture: {
          type: 'slightly_hunched',
          forward_head: true,
          thoracic_kyphosis: 'increased',
        },
        mobility: {
          hip_extension: 'reduced',
          shoulder_mobility: 'moderately_reduced',
        },
      },
      options: {
        include_fingers: true,
        include_toes: true,
        include_facial_bones: false,
        include_joint_constraints: true,
        rest_pose: 'A_POSE',
        export_formats: ['glb', 'gltf', 'json'],
      },
    });
    defaultSkeletonId = initialSkeleton.metadata.skeletonId;
    return defaultSkeletonId;
  };

  // Templates
  app.get('/api/skeleton/templates', (_req, res) => {
    res.json({
      templates: skeletonTemplateManager.listTemplates(),
      defaultSkeletonId: ensureDefaultSkeleton(),
    });
  });

  // Generate skeleton (sync or async)
  app.post('/api/skeleton/generate', (req, res) => {
    try {
      const parsed = GenerateSkeletonRequestSchema.parse(req.body);

      if (parsed.options?.async) {
        const job = skeletonPipeline.enqueueAsyncGeneration(parsed);
        res.status(202).json({
          generation_status: 'queued',
          job_id: job.jobId,
          status_url: `/api/jobs/${job.jobId}`,
        });
        return;
      }

      const pkg = skeletonPipeline.generateSkeleton(parsed);
      res.status(201).json({
        generation_status: pkg.validation.status === 'failed' ? 'failed' : 'completed',
        skeleton_id: pkg.metadata.skeletonId,
        template_used: pkg.metadata.templateId,
        bone_count: {
          anatomical: pkg.metadata.anatomicalBoneCount,
          animation: pkg.metadata.animationBoneCount,
          deforming: pkg.metadata.deformingBoneCount,
        },
        joint_count: {
          anatomical: pkg.metadata.anatomicalJointCount,
          animation: pkg.metadata.animationJointCount,
        },
        height: {
          cm: pkg.metadata.proportions.heightCm,
          meters: pkg.metadata.proportions.heightMeters,
        },
        rest_pose: pkg.metadata.restPose,
        validation_report: pkg.validation,
        available_export_files: {
          glb: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=glb`,
          gltf: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=gltf`,
          json: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=json`,
        },
        warnings: pkg.validation.warnings,
        errors: pkg.validation.failedChecks,
        skeleton: pkg,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({ error: 'Validation error', details: err.issues });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid request' });
    }
  });

  // Adapt existing skeleton
  app.post('/api/skeleton/adapt', (req, res) => {
    try {
      const parsed = AdaptSkeletonRequestSchema.parse(req.body);
      const pkg = skeletonPipeline.adaptSkeleton(parsed);
      res.status(201).json({
        generation_status: pkg.validation.status === 'failed' ? 'failed' : 'completed',
        skeleton_id: pkg.metadata.skeletonId,
        source_skeleton_id: parsed.source_skeleton_id,
        template_used: pkg.metadata.templateId,
        bone_count: {
          anatomical: pkg.metadata.anatomicalBoneCount,
          animation: pkg.metadata.animationBoneCount,
          deforming: pkg.metadata.deformingBoneCount,
        },
        joint_count: {
          anatomical: pkg.metadata.anatomicalJointCount,
          animation: pkg.metadata.animationJointCount,
        },
        height: {
          cm: pkg.metadata.proportions.heightCm,
          meters: pkg.metadata.proportions.heightMeters,
        },
        rest_pose: pkg.metadata.restPose,
        validation_report: pkg.validation,
        skeleton: pkg,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({ error: 'Validation error', details: err.issues });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Adaptation error' });
    }
  });

  // Retrieve full skeleton package
  app.get('/api/skeleton/:skeletonId', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const pkg = skeletonPipeline.getSkeleton(id);
      res.json(pkg);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Not found' });
    }
  });

  // Hierarchy
  app.get('/api/skeleton/:skeletonId/hierarchy', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const layer = req.query.layer === 'anatomical' ? 'anatomical' : 'animation';
      res.json(mcpToolAPI.get_bone_hierarchy(id, layer));
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Not found' });
    }
  });

  // Joints
  app.get('/api/skeleton/:skeletonId/joints', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const pkg = skeletonPipeline.getSkeleton(id);
      const layer = req.query.layer === 'anatomical' ? 'anatomical' : 'animation';
      res.json({
        skeleton_id: id,
        layer,
        joints: layer === 'anatomical' ? pkg.anatomicalJoints : pkg.animationJoints,
      });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Not found' });
    }
  });

  // Validate
  app.get('/api/skeleton/:skeletonId/validate', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const report = mcpToolAPI.validate_skeleton(id);
      res.json(report);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Not found' });
    }
  });

  // Rest pose switch
  app.post('/api/skeleton/:skeletonId/rest-pose', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const pose = RestPoseSchema.parse(req.body?.rest_pose);
      const updated = skeletonPipeline.switchRestPose(id, pose);
      res.json({
        skeleton_id: id,
        rest_pose: updated.metadata.restPose,
        validation_report: updated.validation,
        skeleton: updated,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid rest pose request' });
    }
  });

  // Modify bone
  app.patch('/api/skeleton/:skeletonId/bones/:boneId', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const payload = ModifyBoneRequestSchema.parse({
        ...req.body,
        skeleton_id: id,
        bone_id: req.params.boneId,
      });
      res.json(mcpToolAPI.modify_bone(payload));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid bone modification' });
    }
  });

  // Modify joint constraints
  app.patch('/api/skeleton/:skeletonId/joints/:jointId', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const payload = ModifyJointRequestSchema.parse({
        ...req.body,
        skeleton_id: id,
        joint_id: req.params.jointId,
      });
      res.json(mcpToolAPI.modify_joint(payload));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid joint modification' });
    }
  });

  // Export GLB / glTF / JSON
  app.get('/api/skeleton/:skeletonId/export', (req, res) => {
    try {
      const id = safeId(req.params.skeletonId, 'skel_');
      const format = String(req.query.format ?? 'glb').toLowerCase();
      const target = req.query.target === 'anatomical' ? 'anatomical' : 'animation';
      const pkg = skeletonPipeline.getSkeleton(id);

      if (pkg.validation.status === 'failed') {
        res.status(422).json({
          error: 'Skeleton failed validation and cannot be exported as production asset.',
          validation: pkg.validation,
        });
        return;
      }

      if (format === 'glb') {
        const bundle = skeletonExporter.buildGltfBundle(pkg, target);
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Content-Disposition', `attachment; filename="${id}_${target}.glb"`);
        res.send(Buffer.from(bundle.glbBuffer));
        return;
      }

      if (format === 'gltf') {
        const bundle = skeletonExporter.buildGltfBundle(pkg, target);
        res.setHeader('Content-Type', 'model/gltf+json');
        res.setHeader('Content-Disposition', `attachment; filename="${id}_${target}.gltf"`);
        res.send(JSON.stringify(bundle.gltfJsonStandalone, null, 2));
        return;
      }

      if (format === 'json') {
        const jsonStr = skeletonExporter.exportJSON(pkg);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${id}_metadata.json"`);
        res.send(jsonStr);
        return;
      }

      res.status(400).json({ error: `Unsupported export format '${format}'. Supported: glb, gltf, json.` });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Export error' });
    }
  });

  // Body Generation Engine REST API
  app.get('/api/body/templates', (_req, res) => {
    try {
      res.json({ templates: bodyGenerationService.listTemplates() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list body templates' });
    }
  });

  app.post('/api/body/generate', (req, res) => {
    try {
      const pkg = bodyGenerationService.generateBody(req.body);
      res.status(201).json({
        generation_status: pkg.generationStatus,
        body_id: pkg.bodyId,
        skeleton_id: pkg.skeletonId,
        template_id: pkg.templateId,
        vertex_count: pkg.meshStatistics.vertexCount,
        triangle_count: pkg.meshStatistics.triangleCount,
        topology_validation: pkg.topologyValidation,
        fit_validation: pkg.skeletonFitValidation,
        body: pkg,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Body generation failed' });
    }
  });

  app.get('/api/body/:bodyId', (req, res) => {
    try {
      const pkg = bodyGenerationService.getBody(req.params.bodyId);
      res.json(pkg);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Body not found' });
    }
  });

  app.get('/api/body/:bodyId/mesh', (req, res) => {
    try {
      const pkg = bodyGenerationService.getBody(req.params.bodyId);
      res.json(pkg.meshData);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Body mesh not found' });
    }
  });

  app.get('/api/body/:bodyId/export', (req, res) => {
    try {
      const pkg = bodyGenerationService.getBody(req.params.bodyId);
      const format = String(req.query.format ?? 'glb').toLowerCase();

      if (format === 'glb') {
        const glbBuf = bodyMeshExporter.buildBodyGlbBuffer(pkg);
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Content-Disposition', `attachment; filename="${pkg.bodyId}_mesh.glb"`);
        res.send(Buffer.from(glbBuf));
        return;
      }

      if (format === 'json') {
        const jsonStr = bodyMeshExporter.exportBodyJSON(pkg);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${pkg.bodyId}_metadata.json"`);
        res.send(jsonStr);
        return;
      }

      res.status(400).json({ error: `Unsupported body export format '${format}'. Supported: glb, json.` });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Body export error' });
    }
  });

  // Async Job Status & Cancel
  app.get('/api/jobs/:jobId', (req, res) => {
    try {
      const id = safeId(req.params.jobId, 'job_');
      res.json(skeletonPipeline.getJob(id));
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Job not found' });
    }
  });

  app.post('/api/jobs/:jobId/cancel', (req, res) => {
    try {
      const id = safeId(req.params.jobId, 'job_');
      res.json(skeletonPipeline.cancelJob(id));
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Job not found' });
    }
  });

  // MCP Connector Discovery & Safe Invocation
  app.get('/api/mcp/tools', (_req, res) => {
    res.json({
      protocol: 'mcp-ready-http-bridge',
      version: '1.0.0',
      tools: MCP_TOOL_CATALOG,
    });
  });

  app.post('/api/mcp/invoke/:toolName', (req, res) => {
    try {
      const toolName = req.params.toolName;
      const body = req.body ?? {};
      switch (toolName) {
        case 'analyze_skeleton_request':
          res.json(mcpToolAPI.analyze_skeleton_request(body));
          return;
        case 'list_skeleton_templates':
          res.json(mcpToolAPI.list_skeleton_templates());
          return;
        case 'generate_skeleton':
          res.json(mcpToolAPI.generate_skeleton(body));
          return;
        case 'adapt_skeleton':
          res.json(mcpToolAPI.adapt_skeleton(body));
          return;
        case 'get_skeleton':
          res.json(mcpToolAPI.get_skeleton(body.skeleton_id));
          return;
        case 'get_bone_hierarchy':
          res.json(mcpToolAPI.get_bone_hierarchy(body.skeleton_id, body.layer));
          return;
        case 'get_bone_details':
          res.json(mcpToolAPI.get_bone_details(body.skeleton_id, body.bone_id, body.layer));
          return;
        case 'get_joint_details':
          res.json(mcpToolAPI.get_joint_details(body.skeleton_id, body.joint_id, body.layer));
          return;
        case 'get_joint_constraints':
          res.json(mcpToolAPI.get_joint_constraints(body.skeleton_id, body.joint_id, body.layer));
          return;
        case 'modify_bone':
          res.json(mcpToolAPI.modify_bone(body));
          return;
        case 'modify_joint':
          res.json(mcpToolAPI.modify_joint(body));
          return;
        case 'change_rest_pose':
          res.json(mcpToolAPI.change_rest_pose(body.skeleton_id, body.rest_pose));
          return;
        case 'validate_skeleton':
          res.json(mcpToolAPI.validate_skeleton(body.skeleton_id));
          return;
        case 'export_skeleton_glb':
          res.json(mcpToolAPI.export_skeleton_glb(body.skeleton_id, body.target));
          return;
        case 'export_skeleton_gltf':
          res.json(mcpToolAPI.export_skeleton_gltf(body.skeleton_id, body.target));
          return;
        case 'export_skeleton_json':
          res.json(mcpToolAPI.export_skeleton_json(body.skeleton_id));
          return;
        case 'get_skeleton_job_status':
          res.json(mcpToolAPI.get_skeleton_job_status(body.job_id));
          return;
        case 'retrieve_skeleton_asset':
          res.json(mcpToolAPI.retrieve_skeleton_asset(body.job_id_or_skeleton_id));
          return;
        default:
          res.status(404).json({ error: `Unknown MCP tool '${toolName}'.` });
      }
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({ error: 'MCP parameter validation error', details: err.issues });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'MCP execution error' });
    }
  });

  return app;
}

function resolveListenPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const p = Number(args[i + 1]);
      if (Number.isFinite(p) && p > 0) return p;
    } else if (args[i].startsWith('--port=')) {
      const p = Number(args[i].split('=')[1]);
      if (Number.isFinite(p) && p > 0) return p;
    }
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT ?? 3000);
  return Number.isFinite(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = resolveListenPort();
  app.listen(port, '0.0.0.0', () => {
    console.log(`OsteoRig Engine listening on http://0.0.0.0:${port}`);
  });
}

// Start HTTP server when executed directly (avoid starting during Vitest imports)
if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  startServer();
}
