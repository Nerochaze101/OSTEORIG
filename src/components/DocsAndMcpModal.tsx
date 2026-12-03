import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { downloadSourceArtifact, skeletonApi } from '../api/client';

interface DocsAndMcpModalProps {
  open: boolean;
  onClose: () => void;
}

export function DocsAndMcpModal({ open, onClose }: DocsAndMcpModalProps) {
  const [tools, setTools] = useState<
    Array<{ name: string; description: string; readOnly: boolean; parameters: string[] }>
  >([]);

  useEffect(() => {
    if (!open) return;
    skeletonApi
      .listMcpTools()
      .then((res) => setTools(res.tools))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4">
      <div className="flex max-h-[88dvh] w-full max-w-4xl flex-col rounded-t-2xl sm:rounded-lg border border-slate-800 bg-[#0d1119] text-slate-200">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-5">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-100">
            API, Coordinates &amp; MCP Reference
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close documentation"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs leading-relaxed">
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded border border-slate-800 bg-slate-900/50 p-3.5">
              <h3 className="mb-1.5 font-display text-xs font-semibold text-cyan-400">
                Coordinate &amp; Unit Conventions
              </h3>
              <ul className="space-y-1 text-slate-300 font-mono text-[11px]">
                <li>Internal Units: Meters (m) · API Stature: cm / m</li>
                <li>Angle Units: Degrees (API) · Radians (Three.js/glTF)</li>
                <li>glTF / Three.js: Right-Handed Y-Up (+X Left, +Y Up, +Z Forward)</li>
                <li>Blender Target: Right-Handed Z-Up (+X Left, -Y Forward, +Z Up)</li>
                <li>Bone Primary Axis: +Y (Head to Tail), Unit Scale [1,1,1]</li>
              </ul>
            </div>

            <div className="rounded border border-slate-800 bg-slate-900/50 p-3.5">
              <h3 className="mb-1.5 font-display text-xs font-semibold text-cyan-400">
                REST Generation &amp; Asset Endpoints
              </h3>
              <ul className="space-y-1 text-slate-300 font-mono text-[11px]">
                <li>POST /api/skeleton/generate (sync or async job)</li>
                <li>POST /api/skeleton/adapt</li>
                <li>GET /api/skeleton/templates</li>
                <li>GET /api/skeleton/:id · /hierarchy · /joints · /validate</li>
                <li>GET /api/skeleton/:id/export?format=glb|gltf|json</li>
                <li>GET /api/jobs/:jobId · POST /api/jobs/:jobId/cancel</li>
              </ul>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-800 bg-slate-900/50 p-3.5">
            <div>
              <h3 className="font-display text-xs font-semibold text-slate-100">
                Body Engine Source Code Export
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Download the complete Phase 4 body-generation source archive and file manifest.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void downloadSourceArtifact('osteorig_body_engine_source.zip')}
                className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Download ZIP</span>
              </button>
              <button
                type="button"
                onClick={() => void downloadSourceArtifact('SOURCE_MANIFEST.md')}
                className="flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Download Manifest (.md)</span>
              </button>
            </div>
          </section>

          <section>
            <h3 className="mb-2 font-display text-xs font-semibold text-slate-100">
              MCP Connector Service Functions ({tools.length})
            </h3>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {tools.map((t) => (
                <div
                  key={t.name}
                  className="rounded border border-slate-800/90 bg-slate-900/40 px-3 py-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-cyan-300">{t.name}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {t.readOnly ? 'read-only' : 'mutation'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{t.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
