/**
 * BodyGeneratorPanel: Parameter controls for generating and fitting parametric human body meshes.
 */

import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadSourceArtifact } from '../api/client';
import type { BuildProfile, SexProfile } from '../engine/types';
import type { BodyTemplate, GeneratedBodyPackage } from '../engine/body/bodyTypes';

interface BodyGeneratorPanelProps {
  templates: BodyTemplate[];
  activeSkeletonId: string | null;
  generatedBody: GeneratedBodyPackage | null;
  busy: boolean;
  onGenerateBody: (req: {
    skeleton_id: string;
    template_id: string;
    height_cm: number;
    age: number;
    sex_profile: SexProfile;
    build: BuildProfile | 'heavy' | 'obese' | 'frail';
    posture?: {
      type: 'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed';
      forward_head: boolean;
      thoracic_kyphosis: 'normal' | 'reduced' | 'increased' | 'pronounced';
    };
  }) => void;
  onExportBody: (format: 'glb' | 'json') => void;
}

export function BodyGeneratorPanel({
  templates,
  activeSkeletonId,
  generatedBody,
  busy,
  onGenerateBody,
  onExportBody,
}: BodyGeneratorPanelProps) {
  const [templateId, setTemplateId] = useState<string>('adult_male');
  const [heightCm, setHeightCm] = useState<number>(178);
  const [age, setAge] = useState<number>(30);
  const [sexProfile, setSexProfile] = useState<SexProfile>('masculine');
  const [build, setBuild] = useState<BuildProfile | 'heavy' | 'obese' | 'frail'>('average');
  const [postureType, setPostureType] = useState<
    'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed'
  >('erect');
  const [forwardHead, setForwardHead] = useState<boolean>(false);
  const [kyphosis, setKyphosis] = useState<'normal' | 'reduced' | 'increased' | 'pronounced'>('normal');

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return;
    setHeightCm(tpl.defaultHeightCm);
    setAge(tpl.defaultAge);
    setSexProfile(tpl.sexProfile);
    setBuild(tpl.build);
  };

  const handleTriggerGenerate = () => {
    if (!activeSkeletonId) return;
    onGenerateBody({
      skeleton_id: activeSkeletonId,
      template_id: templateId,
      height_cm: heightCm,
      age,
      sex_profile: sexProfile,
      build,
      posture: {
        type: postureType,
        forward_head: forwardHead,
        thoracic_kyphosis: kyphosis,
      },
    });
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-3 pb-6 text-sm lg:pb-3">
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-400">
            Body Template
          </label>
          <select
            value={templateId}
            onChange={(e) => handleTemplateChange(e.target.value)}
            className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.defaultHeightCm} cm)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-400">Height</span>
              <span className="font-mono tabular-nums text-cyan-400">{heightCm} cm</span>
            </div>
            <input
              type="range"
              min={90}
              max={230}
              step={1}
              value={heightCm}
              onChange={(e) => setHeightCm(Number(e.target.value))}
              className="h-6 lg:h-4 w-full cursor-pointer accent-cyan-500"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-400">Age</span>
              <span className="font-mono tabular-nums text-cyan-400">{age} yrs</span>
            </div>
            <input
              type="range"
              min={1}
              max={95}
              step={1}
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="h-6 lg:h-4 w-full cursor-pointer accent-cyan-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Sex Profile</label>
            <select
              value={sexProfile}
              onChange={(e) => setSexProfile(e.target.value as SexProfile)}
              className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="neutral">Neutral</option>
              <option value="masculine">Masculine</option>
              <option value="feminine">Feminine</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Body Build</label>
            <select
              value={build}
              onChange={(e) => setBuild(e.target.value as typeof build)}
              className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="slim">Slim</option>
              <option value="average">Average</option>
              <option value="athletic">Athletic</option>
              <option value="stocky">Stocky</option>
              <option value="heavy">Heavy</option>
              <option value="obese">Obese</option>
              <option value="frail">Frail</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-800/80 pt-3">
          <div className="mb-2 text-xs font-medium text-slate-300">Posture &amp; Spine Curvature</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Posture Profile</label>
              <select
                value={postureType}
                onChange={(e) => setPostureType(e.target.value as typeof postureType)}
                className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                <option value="erect">Erect</option>
                <option value="athletic_ready">Athletic Ready</option>
                <option value="slightly_hunched">Slightly Hunched</option>
                <option value="kyphotic">Kyphotic</option>
                <option value="relaxed">Relaxed</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Thoracic Kyphosis</label>
              <select
                value={kyphosis}
                onChange={(e) => setKyphosis(e.target.value as typeof kyphosis)}
                className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                <option value="reduced">Reduced</option>
                <option value="normal">Normal</option>
                <option value="increased">Increased</option>
                <option value="pronounced">Pronounced</option>
              </select>
            </div>
          </div>
          <label className="mt-2 flex min-h-[44px] lg:min-h-0 cursor-pointer items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={forwardHead}
              onChange={(e) => setForwardHead(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-900 accent-cyan-500"
            />
            Forward-head cervical posture
          </label>
        </div>

        {generatedBody && (
          <div className="rounded border border-emerald-500/30 bg-emerald-950/20 p-3 space-y-1.5 text-xs">
            <div className="font-semibold text-emerald-300">Body Mesh Generated</div>
            <div className="grid grid-cols-2 gap-1 font-mono text-[11px] text-slate-300">
              <span>Vertices:</span>
              <span className="text-right text-cyan-400">{generatedBody.meshStatistics.vertexCount}</span>
              <span>Triangles:</span>
              <span className="text-right text-cyan-400">{generatedBody.meshStatistics.triangleCount}</span>
              <span>Fit Status:</span>
              <span className="text-right text-emerald-400">{generatedBody.skeletonFitValidation.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => onExportBody('glb')}
                className="rounded bg-cyan-500 px-2.5 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Export Body GLB
              </button>
              <button
                type="button"
                onClick={() => onExportBody('json')}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
              >
                Export JSON
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-800/80 pt-3">
        <button
          type="button"
          disabled={busy || !activeSkeletonId}
          onClick={handleTriggerGenerate}
          className="min-h-[48px] lg:min-h-[38px] w-full rounded-lg lg:rounded-md bg-cyan-500 px-4 py-2.5 lg:py-2 text-sm lg:text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 active:scale-[0.99] disabled:opacity-50 whitespace-nowrap"
        >
          {busy ? 'Generating Body Mesh...' : 'Generate & Fit Body Mesh'}
        </button>

        <div className="border-t border-slate-800/80 pt-2.5">
          <div className="mb-1.5 text-[11px] font-medium text-slate-400">
            Phase 4 Source Export
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void downloadSourceArtifact('osteorig_body_engine_source.zip')}
              className="flex min-h-[44px] lg:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span>Source .ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => void downloadSourceArtifact('SOURCE_MANIFEST.md')}
              className="flex min-h-[44px] lg:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Manifest .MD</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
