import { useState } from 'react';
import type {
  BuildProfile,
  GenerateSkeletonRequest,
  RestPoseType,
  SexProfile,
  SkeletonTemplate,
} from '../engine/types';

interface GeneratorPanelProps {
  templates: SkeletonTemplate[];
  activeSkeletonId: string | null;
  busy: boolean;
  onGenerate: (req: GenerateSkeletonRequest) => void;
  onAdapt: (req: GenerateSkeletonRequest) => void;
}

export function GeneratorPanel({
  templates,
  activeSkeletonId,
  busy,
  onGenerate,
  onAdapt,
}: GeneratorPanelProps) {
  const [templateId, setTemplateId] = useState<string>('elderly_adult');
  const [age, setAge] = useState<number>(75);
  const [heightCm, setHeightCm] = useState<number>(175);
  const [sexProfile, setSexProfile] = useState<SexProfile>('masculine');
  const [build, setBuild] = useState<BuildProfile>('slim');
  const [postureType, setPostureType] = useState<
    'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed'
  >('slightly_hunched');
  const [forwardHead, setForwardHead] = useState<boolean>(true);
  const [kyphosis, setKyphosis] = useState<'normal' | 'reduced' | 'increased' | 'pronounced'>('increased');
  const [hipMobility, setHipMobility] = useState<
    'normal' | 'moderately_reduced' | 'reduced' | 'severely_reduced'
  >('reduced');
  const [shoulderMobility, setShoulderMobility] = useState<
    'normal' | 'moderately_reduced' | 'reduced' | 'severely_reduced'
  >('moderately_reduced');
  const [restPose, setRestPose] = useState<RestPoseType>('A_POSE');
  const [includeFingers, setIncludeFingers] = useState<boolean>(true);
  const [includeToes, setIncludeToes] = useState<boolean>(true);
  const [includeFacial, setIncludeFacial] = useState<boolean>(false);
  const [includeDetailedSpine, setIncludeDetailedSpine] = useState<boolean>(false);

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return;
    setAge(tpl.defaultAge);
    setHeightCm(tpl.defaultHeightCm);
    setSexProfile(tpl.sexProfile);
    setBuild(tpl.build);
    setRestPose(tpl.defaultRestPose);
    setHipMobility(tpl.mobilityDefaults.hipExtension);
    setShoulderMobility(tpl.mobilityDefaults.shoulderMobility);
    if (id === 'elderly_adult') {
      setPostureType('slightly_hunched');
      setForwardHead(true);
      setKyphosis('increased');
    } else {
      setPostureType(id === 'athletic' ? 'athletic_ready' : 'erect');
      setForwardHead(false);
      setKyphosis('normal');
    }
  };

  const buildRequest = (): GenerateSkeletonRequest => ({
    request_id: `ui_${Date.now()}`,
    skeleton_type: 'dual',
    template: templateId,
    character: {
      age,
      sex_profile: sexProfile,
      height_cm: heightCm,
      build,
      posture: {
        type: postureType,
        forward_head: forwardHead,
        thoracic_kyphosis: kyphosis,
      },
      mobility: {
        hip_extension: hipMobility,
        shoulder_mobility: shoulderMobility,
      },
    },
    options: {
      include_fingers: includeFingers,
      include_toes: includeToes,
      include_facial_bones: includeFacial,
      include_detailed_spine: includeDetailedSpine,
      include_joint_constraints: true,
      rest_pose: restPose,
      export_formats: ['glb', 'gltf', 'json'],
    },
  });

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-3 pb-6 text-sm lg:pb-3">
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-400">
            Reference Template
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
              min={55}
              max={220}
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
            <label className="mb-1 block text-xs text-slate-400">Build</label>
            <select
              value={build}
              onChange={(e) => setBuild(e.target.value as BuildProfile)}
              className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="slim">Slim</option>
              <option value="average">Average</option>
              <option value="athletic">Athletic</option>
              <option value="stocky">Stocky</option>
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

        <div className="border-t border-slate-800/80 pt-3">
          <div className="mb-2 text-xs font-medium text-slate-300">Mobility Constraints</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Hip Extension</label>
              <select
                value={hipMobility}
                onChange={(e) => setHipMobility(e.target.value as typeof hipMobility)}
                className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                <option value="normal">Normal</option>
                <option value="moderately_reduced">Moderately Reduced</option>
                <option value="reduced">Reduced</option>
                <option value="severely_reduced">Severely Reduced</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Shoulder ROM</label>
              <select
                value={shoulderMobility}
                onChange={(e) => setShoulderMobility(e.target.value as typeof shoulderMobility)}
                className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                <option value="normal">Normal</option>
                <option value="moderately_reduced">Moderately Reduced</option>
                <option value="reduced">Reduced</option>
                <option value="severely_reduced">Severely Reduced</option>
              </select>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800/80 pt-3">
          <div className="mb-2 text-xs font-medium text-slate-300">Rig Configuration &amp; Rest Pose</div>
          <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-md bg-slate-900 p-1">
            {(['A_POSE', 'T_POSE'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setRestPose(p)}
                className={`min-h-[40px] lg:min-h-0 rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  restPose === p
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p === 'A_POSE' ? 'A-Pose' : 'T-Pose'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-300">
            <label className="flex min-h-[44px] lg:min-h-0 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeFingers}
                onChange={(e) => setIncludeFingers(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              Hand Fingers
            </label>
            <label className="flex min-h-[44px] lg:min-h-0 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeToes}
                onChange={(e) => setIncludeToes(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              Foot Toes
            </label>
            <label className="flex min-h-[44px] lg:min-h-0 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeFacial}
                onChange={(e) => setIncludeFacial(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              Jaw &amp; Facial
            </label>
            <label className="flex min-h-[44px] lg:min-h-0 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeDetailedSpine}
                onChange={(e) => setIncludeDetailedSpine(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              Detailed Spine
            </label>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-800/80 pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => onGenerate(buildRequest())}
          className="min-h-[48px] lg:min-h-[38px] w-full rounded-lg lg:rounded-md bg-cyan-500 px-4 py-2.5 lg:py-2 text-sm lg:text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 active:scale-[0.99] disabled:opacity-50 whitespace-nowrap"
        >
          {busy ? 'Generating Skeleton...' : 'Generate New Skeleton'}
        </button>
        {activeSkeletonId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAdapt(buildRequest())}
            className="min-h-[44px] lg:min-h-[36px] w-full rounded-lg lg:rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm lg:text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 whitespace-nowrap"
          >
            Adapt Current Skeleton
          </button>
        )}
      </div>
    </div>
  );
}
