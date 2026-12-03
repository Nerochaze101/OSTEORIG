import { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import type { BoneRecord, GeneratedSkeletonPackage, JointRecord } from '../engine/types';
import type { GlbVerificationSummary, SkeletonLayerView } from './ThreeJSkeletonViewer';

interface InspectorPanelProps {
  skeleton: GeneratedSkeletonPackage | null;
  activeLayer: SkeletonLayerView;
  selectedBoneId: string | null;
  selectedJointId: string | null;
  glbSummary: GlbVerificationSummary | null;
  verifyingGlb: boolean;
  onSelectBone: (id: string) => void;
  onSelectJoint: (id: string) => void;
  onExport: (format: 'glb' | 'gltf' | 'json') => void;
  onVerifyGlb: () => void;
  onUpdateJointLimit: (params: {
    jointId: string;
    axis: 'X' | 'Y' | 'Z';
    minDeg: number;
    maxDeg: number;
  }) => void;
  onOpenDocs?: () => void;
}

export function InspectorPanel({
  skeleton,
  activeLayer,
  selectedBoneId,
  selectedJointId,
  glbSummary,
  verifyingGlb,
  onSelectBone,
  onSelectJoint,
  onExport,
  onVerifyGlb,
  onUpdateJointLimit,
  onOpenDocs,
}: InspectorPanelProps) {
  const [romLayer, setRomLayer] = useState<'characterRestricted' | 'animationRig' | 'anatomical'>(
    'characterRestricted'
  );
  const [showAllChecks, setShowAllChecks] = useState(false);

  if (!skeleton) {
    return (
      <div className="p-4 text-xs text-slate-500">
        Generate or load a skeleton to inspect bone transforms, joint limits, and validation checks.
      </div>
    );
  }

  const bones = activeLayer === 'anatomical' ? skeleton.anatomicalBones : skeleton.animationBones;
  const joints = activeLayer === 'anatomical' ? skeleton.anatomicalJoints : skeleton.animationJoints;

  const selectedBone: BoneRecord | undefined = selectedBoneId
    ? bones.find((b) => b.id === selectedBoneId)
    : undefined;
  const selectedJoint: JointRecord | undefined = selectedJointId
    ? joints.find((j) => j.id === selectedJointId)
    : undefined;

  const val = skeleton.validation;

  return (
    <div className="flex h-full flex-col overflow-y-auto text-xs">
      {/* Selection Inspector */}
      <div className="border-b border-slate-800/80 p-4">
        {selectedJoint ? (
          <div className="space-y-3">
            <div>
              <div className="text-[11px] font-medium text-amber-400">Selected Joint</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                {selectedJoint.name}
              </div>
              <div className="text-slate-400">{selectedJoint.anatomicalName}</div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-y border-slate-800/70 py-2.5 text-[11px]">
              <div>
                <span className="block text-slate-500">Category</span>
                <span className="font-mono text-slate-200">
                  {selectedJoint.category.replace(/_/g, ' ')}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">Constraint</span>
                <span className="font-mono text-slate-200">{selectedJoint.constraintType}</span>
              </div>
              <div>
                <span className="block text-slate-500">Parent Bone</span>
                <button
                  type="button"
                  onClick={() => onSelectBone(selectedJoint.parentBoneId)}
                  className="font-mono text-cyan-400 hover:underline"
                >
                  {selectedJoint.parentBoneId}
                </button>
              </div>
              <div>
                <span className="block text-slate-500">Child Bone</span>
                <button
                  type="button"
                  onClick={() => onSelectBone(selectedJoint.childBoneId)}
                  className="font-mono text-cyan-400 hover:underline"
                >
                  {selectedJoint.childBoneId}
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] text-slate-400">Allowed Movements</div>
              <div className="text-[11px] leading-relaxed text-slate-200">
                {selectedJoint.allowedMovements.map((m) => m.replace(/_/g, ' ')).join(' · ')}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">ROM Limits (Degrees)</span>
                <select
                  value={romLayer}
                  onChange={(e) => setRomLayer(e.target.value as typeof romLayer)}
                  className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300"
                >
                  <option value="characterRestricted">Character</option>
                  <option value="animationRig">Anim Rig</option>
                  <option value="anatomical">Anatomical</option>
                </select>
              </div>
              <div className="space-y-2">
                {Object.values(selectedJoint.rangeOfMotion[romLayer]).map((lim) => (
                  <div key={lim.axis} className="rounded border border-slate-800/80 bg-slate-900/60 p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-medium text-cyan-400">
                        Axis {lim.axis} ({lim.negativeMovement} / {lim.positiveMovement})
                      </span>
                      <span className="font-mono tabular-nums text-slate-200">
                        [{lim.minDeg}°, {lim.maxDeg}°]
                      </span>
                    </div>
                    {romLayer === 'characterRestricted' && (
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between text-[11px] lg:text-[10px] text-slate-400">
                          Min°
                          <input
                            type="number"
                            value={lim.minDeg}
                            onChange={(e) =>
                              onUpdateJointLimit({
                                jointId: selectedJoint.id,
                                axis: lim.axis,
                                minDeg: Number(e.target.value),
                                maxDeg: Math.max(Number(e.target.value), lim.maxDeg),
                              })
                            }
                            className="ml-1 min-h-[40px] lg:min-h-0 w-16 lg:w-14 rounded border border-slate-800 bg-slate-950 px-1.5 py-1 lg:py-0.5 text-right font-mono tabular-nums text-slate-200"
                          />
                        </label>
                        <label className="flex items-center justify-between text-[11px] lg:text-[10px] text-slate-400">
                          Max°
                          <input
                            type="number"
                            value={lim.maxDeg}
                            onChange={(e) =>
                              onUpdateJointLimit({
                                jointId: selectedJoint.id,
                                axis: lim.axis,
                                minDeg: Math.min(lim.minDeg, Number(e.target.value)),
                                maxDeg: Number(e.target.value),
                              })
                            }
                            className="ml-1 min-h-[40px] lg:min-h-0 w-16 lg:w-14 rounded border border-slate-800 bg-slate-950 px-1.5 py-1 lg:py-0.5 text-right font-mono tabular-nums text-slate-200"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : selectedBone ? (
          <div className="space-y-3">
            <div>
              <div className="text-[11px] font-medium text-cyan-400">Selected Bone</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                {selectedBone.name}
              </div>
              <div className="text-slate-400">{selectedBone.anatomicalName}</div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-y border-slate-800/70 py-2.5 text-[11px]">
              <div>
                <span className="block text-slate-500">Length</span>
                <span className="font-mono tabular-nums text-slate-100">
                  {(selectedBone.length * 100).toFixed(2)} cm ({selectedBone.length.toFixed(4)} m)
                </span>
              </div>
              <div>
                <span className="block text-slate-500">Region · Side</span>
                <span className="font-mono text-slate-200">
                  {selectedBone.region} · {selectedBone.side}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">Parent</span>
                {selectedBone.parentId ? (
                  <button
                    type="button"
                    onClick={() => onSelectBone(selectedBone.parentId!)}
                    className="font-mono text-cyan-400 hover:underline"
                  >
                    {selectedBone.parentId}
                  </button>
                ) : (
                  <span className="font-mono text-slate-500">None (Root)</span>
                )}
              </div>
              <div>
                <span className="block text-slate-500">Deform Role</span>
                <span className="font-mono text-slate-200">
                  {selectedBone.isDeforming ? 'Deforming' : 'Helper / Reference'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Head (m)</span>
                <span className="text-slate-200">
                  [{selectedBone.headPosition.map((v) => v.toFixed(3)).join(', ')}]
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tail (m)</span>
                <span className="text-slate-200">
                  [{selectedBone.tailPosition.map((v) => v.toFixed(3)).join(', ')}]
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Local Euler°</span>
                <span className="text-slate-200">
                  [{selectedBone.localEulerDeg.map((v) => v.toFixed(1)).join(', ')}]
                </span>
              </div>
            </div>

            {selectedBone.childIds.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] text-slate-400">
                  Children ({selectedBone.childIds.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBone.childIds.map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onSelectBone(cid)}
                      className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-400 hover:border-cyan-500/50"
                    >
                      {cid}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedBone.associatedJointIds.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] text-slate-400">Associated Joints</div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBone.associatedJointIds.map((jid) => (
                    <button
                      key={jid}
                      type="button"
                      onClick={() => onSelectJoint(jid)}
                      className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-amber-400 hover:border-amber-500/50"
                    >
                      {jid}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedBone.fusedParts && selectedBone.fusedParts.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] text-slate-400">Fused Anatomical Sub-Parts</div>
                <ul className="space-y-1 text-[11px] text-slate-300">
                  {selectedBone.fusedParts.map((fp) => (
                    <li key={fp.id} className="rounded bg-slate-900/70 px-2 py-1">
                      <span className="font-medium text-slate-100">{fp.name}</span> — {fp.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-slate-400">
            <div className="font-medium text-slate-200">Active Skeleton Summary</div>
            <div className="grid grid-cols-2 gap-y-1.5 font-mono text-[11px] tabular-nums">
              <span className="text-slate-500">Skeleton ID</span>
              <span className="text-right text-slate-200">{skeleton.metadata.skeletonId}</span>
              <span className="text-slate-500">Age Profile</span>
              <span className="text-right text-slate-200">{skeleton.metadata.ageProfile.ageGroup} ({skeleton.metadata.ageProfile.ageYears}y)</span>
              <span className="text-slate-500">Stature</span>
              <span className="text-right text-slate-200">{skeleton.metadata.proportions.heightCm.toFixed(1)} cm</span>
              <span className="text-slate-500">Head Ratio</span>
              <span className="text-right text-slate-200">1:{(1 / skeleton.metadata.proportions.headToBodyRatio).toFixed(1)}</span>
              <span className="text-slate-500">Anatomical</span>
              <span className="text-right text-slate-200">{skeleton.metadata.anatomicalBoneCount} bones</span>
              <span className="text-slate-500">Anim Rig</span>
              <span className="text-right text-slate-200">{skeleton.metadata.deformingBoneCount} deform ({skeleton.metadata.animationBoneCount} total)</span>
            </div>
            <p className="pt-1 text-[11px] text-slate-500">
              Click any bone or joint in the 3D viewport or hierarchy tree to inspect transforms and constraints.
            </p>
          </div>
        )}
      </div>

      {/* Validation Status */}
      <div className="border-b border-slate-800/80 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-200">Validation Report</span>
          <span
            className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${
              val.status === 'passed'
                ? 'text-emerald-400'
                : val.status === 'passed_with_warnings'
                  ? 'text-amber-400'
                  : 'text-rose-400'
            }`}
          >
            {val.status === 'passed' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : val.status === 'passed_with_warnings' ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            {val.passedCount}/{val.totalChecks} Checks Passed
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowAllChecks(!showAllChecks)}
          className="text-[11px] text-cyan-400 hover:underline"
        >
          {showAllChecks ? 'Hide detailed checks' : 'Inspect all validation checks'}
        </button>

        {showAllChecks && (
          <div className="max-h-44 space-y-1 overflow-y-auto rounded border border-slate-800/80 bg-slate-900/60 p-2">
            {[...val.failedChecks, ...val.warnings, ...val.passedChecks].map((c) => (
              <div key={c.code} className="flex items-start justify-between gap-2 text-[10px]">
                <span className={c.passed ? 'text-slate-300' : 'text-amber-300'}>{c.name}</span>
                <span className={`shrink-0 font-mono ${c.passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {c.passed ? 'PASS' : c.severity.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export & Round-Trip Verification */}
      <div className="p-4 pb-6 lg:pb-4 space-y-2.5">
        <div className="font-medium text-slate-200">Export &amp; Pipeline Verification</div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onExport('glb')}
            className="min-h-[44px] lg:min-h-0 rounded border border-cyan-500/40 bg-cyan-500/15 py-2 lg:py-1.5 font-mono text-xs lg:text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/25 whitespace-nowrap"
          >
            .GLB
          </button>
          <button
            type="button"
            onClick={() => onExport('gltf')}
            className="min-h-[44px] lg:min-h-0 rounded border border-slate-700 bg-slate-900 py-2 lg:py-1.5 font-mono text-xs lg:text-[11px] text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            .glTF
          </button>
          <button
            type="button"
            onClick={() => onExport('json')}
            className="min-h-[44px] lg:min-h-0 rounded border border-slate-700 bg-slate-900 py-2 lg:py-1.5 font-mono text-xs lg:text-[11px] text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            .JSON
          </button>
        </div>

        <button
          type="button"
          disabled={verifyingGlb}
          onClick={onVerifyGlb}
          className="min-h-[44px] lg:min-h-0 w-full rounded border border-slate-700 bg-slate-900 py-2 lg:py-1.5 text-xs lg:text-[11px] font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          {verifyingGlb ? 'Parsing GLB via Three.js GLTFLoader...' : 'Verify GLB Round-Trip in Three.js'}
        </button>

        {glbSummary && (
          <div className="rounded border border-emerald-500/30 bg-emerald-950/20 p-2.5 font-mono text-[10px] text-emerald-300 space-y-1">
            <div className="font-semibold">GLB Verified via THREE.GLTFLoader</div>
            <div>Binary Size: {glbSummary.byteLength} bytes</div>
            <div>Imported Nodes: {glbSummary.nodeCount} · Root: {glbSummary.rootName}</div>
            <div>Transforms Finite: {glbSummary.hasValidTransforms ? 'YES' : 'NO'}</div>
          </div>
        )}

        {onOpenDocs && (
          <button
            type="button"
            onClick={onOpenDocs}
            className="lg:hidden min-h-[44px] w-full rounded border border-slate-800 bg-slate-950 py-2 text-xs font-medium text-slate-300 hover:text-slate-100"
          >
            View API &amp; MCP Connector Reference
          </button>
        )}
      </div>
    </div>
  );
}
