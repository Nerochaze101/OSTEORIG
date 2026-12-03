import type {
  GeneratedSkeletonPackage,
  GenerateSkeletonRequest,
  GenerationJobRecord,
  RestPoseType,
  SkeletonTemplate,
  ValidationReport,
} from '../engine/types';

export interface TemplatesResponse {
  templates: SkeletonTemplate[];
  defaultSkeletonId: string;
}

export interface GenerateApiResponse {
  generation_status: string;
  skeleton_id: string;
  template_used: string;
  bone_count: { anatomical: number; animation: number; deforming: number };
  joint_count: { anatomical: number; animation: number };
  height: { cm: number; meters: number };
  rest_pose: RestPoseType;
  validation_report: ValidationReport;
  skeleton: GeneratedSkeletonPackage;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const skeletonApi = {
  async listTemplates(): Promise<TemplatesResponse> {
    return handleJson<TemplatesResponse>(await fetch('/api/skeleton/templates'));
  },

  async getSkeleton(skeletonId: string): Promise<GeneratedSkeletonPackage> {
    return handleJson<GeneratedSkeletonPackage>(await fetch(`/api/skeleton/${skeletonId}`));
  },

  async generateSkeleton(req: GenerateSkeletonRequest): Promise<GenerateApiResponse> {
    return handleJson<GenerateApiResponse>(
      await fetch('/api/skeleton/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      })
    );
  },

  async generateAsync(req: GenerateSkeletonRequest): Promise<{ job_id: string }> {
    return handleJson<{ job_id: string }>(
      await fetch('/api/skeleton/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...req, options: { ...(req.options ?? {}), async: true } }),
      })
    );
  },

  async getJobStatus(jobId: string): Promise<GenerationJobRecord> {
    return handleJson<GenerationJobRecord>(await fetch(`/api/jobs/${jobId}`));
  },

  async switchRestPose(
    skeletonId: string,
    restPose: RestPoseType
  ): Promise<{ skeleton: GeneratedSkeletonPackage; rest_pose: RestPoseType }> {
    return handleJson(
      await fetch(`/api/skeleton/${skeletonId}/rest-pose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rest_pose: restPose }),
      })
    );
  },

  async updateJointLimit(params: {
    skeletonId: string;
    jointId: string;
    layer: 'animation' | 'anatomical';
    axis: 'X' | 'Y' | 'Z';
    minDeg: number;
    maxDeg: number;
    restDeg?: number;
  }): Promise<{ validation: ValidationReport }> {
    return handleJson(
      await fetch(`/api/skeleton/${params.skeletonId}/joints/${params.jointId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skeleton_layer: params.layer,
          axis: params.axis,
          min_deg: params.minDeg,
          max_deg: params.maxDeg,
          rest_deg: params.restDeg,
        }),
      })
    );
  },

  async fetchExportArrayBuffer(
    skeletonId: string,
    format: 'glb' | 'gltf' | 'json',
    target: 'animation' | 'anatomical' = 'animation'
  ): Promise<ArrayBuffer> {
    const res = await fetch(
      `/api/skeleton/${skeletonId}/export?format=${format}&target=${target}`
    );
    const contentType = res.headers.get('content-type') || '';
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);

    // Check for HTML startup or fallback document
    if (
      contentType.includes('text/html') ||
      (bytes.length >= 4 &&
        bytes[0] === 0x3c &&
        bytes[1] === 0x21 &&
        bytes[2] === 0x64 &&
        bytes[3] === 0x6f) // '<!do'
    ) {
      throw new Error(
        'Server returned an HTML page (Starting Server...) instead of a binary asset. Please wait a moment and retry export.'
      );
    }

    if (!res.ok) {
      let errMessage = res.statusText;
      try {
        const text = new TextDecoder().decode(buf);
        const json = JSON.parse(text);
        if (json.error) errMessage = json.error;
      } catch {}
      throw new Error(errMessage || 'Export failed');
    }

    if (format === 'glb') {
      if (bytes.length < 12) {
        throw new Error('Exported GLB file is too small to be valid.');
      }
      // Magic bytes check: 'glTF' (0x67, 0x6C, 0x54, 0x46)
      if (bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) {
        throw new Error('Exported GLB file does not start with valid glTF magic bytes (67 6C 54 46).');
      }
    }

    return buf;
  },

  async listMcpTools(): Promise<{ protocol: string; version: string; tools: Array<{ name: string; description: string; readOnly: boolean; parameters: string[] }> }> {
    return handleJson(await fetch('/api/mcp/tools'));
  },
};

export async function downloadSourceArtifact(
  filename: 'osteorig_body_engine_source.zip' | 'SOURCE_MANIFEST.md'
): Promise<void> {
  const res = await fetch(`/${filename}`);
  if (!res.ok) {
    throw new Error(`Failed to download ${filename} (${res.status}).`);
  }
  const contentType = res.headers.get('content-type') || '';
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);

  const isHtmlPrefix =
    bytes.length >= 9 &&
    new TextDecoder().decode(bytes.slice(0, 15)).trim().toLowerCase().startsWith('<!doctype html');

  if (contentType.includes('text/html') || isHtmlPrefix) {
    throw new Error(`Server returned an HTML page instead of ${filename}. Please retry.`);
  }

  if (filename.endsWith('.zip') && (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b)) {
    throw new Error(`Downloaded ${filename} is not a valid ZIP archive.`);
  }

  const mime = filename.endsWith('.zip') ? 'application/zip' : 'text/markdown;charset=utf-8';
  const blob = new Blob([buf], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
