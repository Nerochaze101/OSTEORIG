/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  GitFork,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { skeletonApi } from './api/client';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { analyzeGlbScene, type GlbAssetDiagnostics } from './engine/glb/GlbAssetDiagnostics';
import { buildGlbActionTargets, buildGlbAnimationClips, inspectGlbRig, GLB_ACTIONS, type GlbAction } from './engine/glb/GlbRigController';
import { BodyGeneratorPanel } from './components/BodyGeneratorPanel';
import { DocsAndMcpModal } from './components/DocsAndMcpModal';
import { GeneratorPanel } from './components/GeneratorPanel';
import { HierarchyTreePanel } from './components/HierarchyTreePanel';
import { InspectorPanel } from './components/InspectorPanel';
import {
  ThreeJSkeletonViewer,
  type BoneVisualStyle,
  type CameraPreset,
  type GlbVerificationSummary,
  type ProjectionMode,
  type SkeletonLayerView,
  type ThreeJSkeletonViewerHandle,
} from './components/ThreeJSkeletonViewer';
import type {
  GeneratedSkeletonPackage,
  GenerateSkeletonRequest,
  SkeletonTemplate,
} from './engine/types';
import type { BodyTemplate, GeneratedBodyPackage } from './engine/body/bodyTypes';

type MobileTab = 'viewport' | 'configure' | 'hierarchy' | 'inspect' | 'body';

async function readGlbFromZip(file: File): Promise<ArrayBuffer> {
  const archive = await file.arrayBuffer();
  const view = new DataView(archive);
  const bytes = new Uint8Array(archive);
  let eocd = -1;
  const scanStart = Math.max(0, bytes.length - 65557);
  for (let offset = bytes.length - 22; offset >= scanStart; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0) throw new Error('The ZIP archive directory could not be read.');
  const entryCount = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    if (name.toLowerCase().endsWith('/character.glb') || name.toLowerCase() === 'character.glb') {
      if (view.getUint32(localOffset, true) !== 0x04034b50) {
        throw new Error('The character GLB entry has an invalid ZIP header.');
      }
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = bytes.slice(dataStart, dataStart + compressedSize);
      if (method === 0) return compressed.buffer;
      if (method === 8) {
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('This browser cannot extract compressed ZIP files. Extract character.glb first, then import it.');
        }
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return await new Response(stream).arrayBuffer();
      }
      throw new Error(`Unsupported ZIP compression method: ${method}.`);
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error('No character.glb was found inside this ZIP archive.');
}

export default function App() {
  const viewerRef = useRef<ThreeJSkeletonViewerHandle | null>(null);

  const [templates, setTemplates] = useState<SkeletonTemplate[]>([]);
  const [bodyTemplates, setBodyTemplates] = useState<BodyTemplate[]>([]);
  const [skeleton, setSkeleton] = useState<GeneratedSkeletonPackage | null>(null);
  const [generatedBody, setGeneratedBody] = useState<GeneratedBodyPackage | null>(null);
  const [bodyViewMode, setBodyViewMode] = useState<'mesh' | 'skeleton' | 'overlay' | 'transparent'>('overlay');

  const [leftTab, setLeftTab] = useState<'generator' | 'hierarchy' | 'body'>('generator');
  const [mobileTab, setMobileTab] = useState<MobileTab>('viewport');
  const [activeLayer, setActiveLayer] = useState<SkeletonLayerView>('animation');
  const [boneStyle, setBoneStyle] = useState<BoneVisualStyle>('octahedral');
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>('perspective');
  const [showJointAxes, setShowJointAxes] = useState<boolean>(true);
  const [showFloorGrid, setShowFloorGrid] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null);
  const [selectedJointId, setSelectedJointId] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [glbSummary, setGlbSummary] = useState<GlbVerificationSummary | null>(null);
  const [verifyingGlb, setVerifyingGlb] = useState<boolean>(false);
  const [importedGlbScene, setImportedGlbScene] = useState<import('three').Object3D | null>(null);
  const [importedGlbReport, setImportedGlbReport] = useState<GlbAssetDiagnostics | null>(null);
  const [glbActionBusy, setGlbActionBusy] = useState(false);
  const [glbActionStatus, setGlbActionStatus] = useState('Load a rigged GLB to access its embedded animations.');
  const [glbAnimations, setGlbAnimations] = useState<THREE.AnimationClip[]>([]);
  const [selectedGlbAnimation, setSelectedGlbAnimation] = useState('');
  const [animationSearch, setAnimationSearch] = useState('');
  const glbMixerRef = useRef<THREE.AnimationMixer | null>(null);
  const glbPlaybackFrameRef = useRef<number | null>(null);
  const glbRestPoseRef = useRef<Map<THREE.Bone, THREE.Quaternion>>(new Map());
  const glbActionFrameRef = useRef<number | null>(null);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);

  // GitHub Pages is static hosting: keep the original-GLB viewer available without API calls.
  // The full skeleton/body generation tools require the Express backend.
  useEffect(() => {
    if (window.location.hostname.endsWith('.github.io')) return;
    let cancelled = false;
    (async () => {
      try {
        const tplRes = await skeletonApi.listTemplates();
        if (cancelled) return;
        setTemplates(tplRes.templates);

        const bodyTplRes = await fetch('/api/body/templates').then((r) => r.json());
        if (cancelled) return;
        setBodyTemplates(bodyTplRes.templates ?? []);

        const initialPkg = await skeletonApi.getSkeleton(tplRes.defaultSkeletonId);
        if (cancelled) return;
        setSkeleton(initialPkg);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load engine.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleImportOriginalGlb = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.zip')) {
        throw new Error('Choose the character .glb file or the original character ZIP archive.');
      }
      const buffer = lowerName.endsWith('.zip') ? await readGlbFromZip(file) : await file.arrayBuffer();
      const loader = new GLTFLoader();
      const gltf = await new Promise<Awaited<ReturnType<GLTFLoader['parseAsync']>>>((resolve, reject) => {
        loader.parse(buffer, '', resolve, reject);
      });
      const report = analyzeGlbScene(gltf.scene, buffer.byteLength, gltf.animations.length);
      const rigReport = inspectGlbRig(gltf.scene);
      const mappedRoles = Object.entries(rigReport.namedRoles).filter(([, names]) => names.length > 0).map(([role]) => role);
      const restPose = new Map<THREE.Bone, THREE.Quaternion>();
      gltf.scene.traverse((object) => {
        if ((object as THREE.Bone).isBone) {
          const bone = object as THREE.Bone;
          restPose.set(bone, bone.quaternion.clone());
        }
      });
      glbRestPoseRef.current = restPose;
      if (glbPlaybackFrameRef.current !== null) cancelAnimationFrame(glbPlaybackFrameRef.current);
      glbMixerRef.current?.stopAllAction();
      glbMixerRef.current = new THREE.AnimationMixer(gltf.scene);
      setGlbAnimations(gltf.animations);
      setSelectedGlbAnimation(gltf.animations[0]?.name ?? '');
      setAnimationSearch('');
      setGlbActionStatus(`Native rig loaded · ${rigReport.boneCount} bones · ${gltf.animations.length} embedded animation clips. Select a clip to play the original motion.`);
      setImportedGlbScene(gltf.scene);
      setImportedGlbReport(report);
      setGeneratedBody(null);
      setGlbSummary(null);
      setMobileTab('viewport');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Original GLB import failed.');
    } finally {
      event.target.value = '';
    }
  };

  const handleClearOriginalGlb = () => {
    if (glbActionFrameRef.current !== null) cancelAnimationFrame(glbActionFrameRef.current);
    if (glbPlaybackFrameRef.current !== null) cancelAnimationFrame(glbPlaybackFrameRef.current);
    glbActionFrameRef.current = null;
    glbPlaybackFrameRef.current = null;
    glbMixerRef.current?.stopAllAction();
    glbMixerRef.current = null;
    setGlbAnimations([]);
    setSelectedGlbAnimation('');
    setAnimationSearch('');
    for (const [bone, quaternion] of glbRestPoseRef.current) bone.quaternion.copy(quaternion);
    glbRestPoseRef.current.clear();
    setGlbActionBusy(false);
    setGlbActionStatus('Load a rigged GLB to access its embedded animations.');
    setImportedGlbScene(null);
    setImportedGlbReport(null);
  };

  const handleStopEmbeddedAnimation = () => {
    if (glbPlaybackFrameRef.current !== null) cancelAnimationFrame(glbPlaybackFrameRef.current);
    glbPlaybackFrameRef.current = null;
    glbMixerRef.current?.stopAllAction();
    for (const [bone, quaternion] of glbRestPoseRef.current) bone.quaternion.copy(quaternion);
    importedGlbScene?.updateMatrixWorld(true);
    viewerRef.current?.refresh();
    setGlbActionStatus('Embedded animation stopped · rest pose restored.');
  };

  const handlePlayEmbeddedAnimation = () => {
    const clip = glbAnimations.find((item) => item.name === selectedGlbAnimation);
    const mixer = glbMixerRef.current;
    if (!clip || !mixer || !importedGlbScene) return;
    if (glbPlaybackFrameRef.current !== null) cancelAnimationFrame(glbPlaybackFrameRef.current);
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    const looping = /-loop$/i.test(clip.name);
    action.reset();
    action.setLoop(looping ? THREE.LoopRepeat : THREE.LoopOnce, looping ? Infinity : 1);
    action.clampWhenFinished = !looping;
    action.play();
    const clock = new THREE.Clock();
    setGlbActionStatus(`Playing native clip: ${clip.name}${looping ? ' · looping' : ''}`);
    const tick = () => {
      mixer.update(Math.min(clock.getDelta(), 0.1));
      importedGlbScene.updateMatrixWorld(true);
      viewerRef.current?.refresh();
      if (looping || action.isRunning()) {
        glbPlaybackFrameRef.current = requestAnimationFrame(tick);
      } else {
        glbPlaybackFrameRef.current = null;
        setGlbActionStatus(`Finished native clip: ${clip.name}`);
      }
    };
    glbPlaybackFrameRef.current = requestAnimationFrame(tick);
  };

  const animateImportedGlb = (action: string, duration = 700, loop = false): Promise<number> => {
    const restPose = glbRestPoseRef.current;
    if (!importedGlbScene || restPose.size === 0) return Promise.resolve(0);
    if (glbActionFrameRef.current !== null) cancelAnimationFrame(glbActionFrameRef.current);

    // Targets are calculated in anatomical world axes, then converted back into
    // each bone's parent-local space. This respects the imported rig's actual
    // joint orientations instead of assuming local X/Z mean the same thing.
    const targets = buildGlbActionTargets(importedGlbScene, restPose, action as GlbAction);
    const touched = [...targets].filter(([bone, target]) => {
      const rest = restPose.get(bone)!;
      return 1 - Math.abs(rest.dot(target)) > 0.00001;
    }).length;

    const start = performance.now();
    const totalDuration = loop ? duration * 2 : duration;
    return new Promise<number>((resolve) => {
      const tick = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / totalDuration);
        const eased = progress * progress * (3 - 2 * progress);
        const frameTargets = loop
          ? buildGlbActionTargets(importedGlbScene, restPose, action as GlbAction, (elapsed / duration) * Math.PI * 2)
          : targets;
        for (const [bone, base] of restPose) {
          if (loop) bone.quaternion.copy(frameTargets.get(bone) ?? base);
          else bone.quaternion.slerpQuaternions(base, frameTargets.get(bone) ?? base, eased);
        }
        importedGlbScene.updateMatrixWorld(true);
        viewerRef.current?.refresh();
        if (progress < 1) {
          glbActionFrameRef.current = requestAnimationFrame(tick);
        } else {
          glbActionFrameRef.current = null;
          resolve(touched);
        }
      };
      glbActionFrameRef.current = requestAnimationFrame(tick);
    });
  };

  const handleGlbAction = async (action: string) => {
    if (glbActionBusy || !importedGlbScene) return;
    setGlbActionBusy(true);
    setGlbActionStatus(`Testing ${action.replace('-', ' ')}…`);
    const cyclic = ['idle', 'walk', 'run', 'jog', 'sprint', 'dance'].includes(action);
    const matched = await animateImportedGlb(action, cyclic ? 900 : 700, cyclic);
    setGlbActionStatus(matched > 0 ? `${action.replace('-', ' ')} test finished · ${matched} bones controlled.` : `No matching bones found for ${action.replace('-', ' ')}. Check the imported bone names.`);
    setGlbActionBusy(false);
  };


  const handleExportAnimatedGlb = async () => {
    if (!importedGlbScene || glbRestPoseRef.current.size === 0) return;
    setGlbActionBusy(true);
    setGlbActionStatus('Baking animation clips into an exported GLB…');
    try {
      const clips = buildGlbAnimationClips(importedGlbScene, glbRestPoseRef.current);
      const exporter = new GLTFExporter();
      const result = await exporter.parseAsync(importedGlbScene, { binary: true, animations: clips });
      const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'OSTEORIG_Animated_Character.glb';
      anchor.click();
      URL.revokeObjectURL(url);
      setGlbActionStatus(`Exported animated GLB · ${clips.length} embedded clips · original skeleton and mesh retained.`);
    } catch (err) {
      setGlbActionStatus(err instanceof Error ? `Animation export failed: ${err.message}` : 'Animation export failed.');
    } finally {
      setGlbActionBusy(false);
    }
  };

  const handleRunAllGlbActions = async () => {
    if (glbActionBusy || !importedGlbScene) return;
    setGlbActionBusy(true);
    const actions = GLB_ACTIONS.filter((action) => action !== 'reset');
    let passed = 0;
    for (const action of actions) {
      setGlbActionStatus(`Running ${action.replace('-', ' ')} (${passed + 1}/${actions.length})…`);
      const cyclic = ['idle', 'walk', 'run', 'jog', 'sprint', 'dance'].includes(action);
      const matched = await animateImportedGlb(action, cyclic ? 500 : 420, cyclic);
      if (matched > 0) passed += 1;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 90));
    }
    await animateImportedGlb('reset', 450);
    setGlbActionStatus(`Test sequence finished · ${passed}/${actions.length} actions found matching bones. Inspect the character for deformation issues.`);
    setGlbActionBusy(false);
  };

  const handleGenerate = async (req: GenerateSkeletonRequest) => {
    setBusy(true);
    setErrorMsg(null);
    setGlbSummary(null);
    try {
      const res = await skeletonApi.generateSkeleton(req);
      setSkeleton(res.skeleton);
      setSelectedBoneId(null);
      setSelectedJointId(null);
      setMobileTab('viewport');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdapt = async (req: GenerateSkeletonRequest) => {
    if (!skeleton) return;
    setBusy(true);
    setErrorMsg(null);
    setGlbSummary(null);
    try {
      const res = await fetch('/api/skeleton/adapt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_skeleton_id: skeleton.metadata.skeletonId,
          request_id: `adapt_${Date.now()}`,
          character: req.character,
          options: req.options,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(body.error || 'Adaptation failed');
      }
      const data = await res.json();
      setSkeleton(data.skeleton);
      setMobileTab('viewport');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Adaptation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBody = async (bodyReq: any) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/body/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyReq),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(errBody.error || 'Body generation failed');
      }
      const data = await res.json();
      setGeneratedBody(data.body);
      setMobileTab('viewport');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Body generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportBody = async (format: 'glb' | 'json') => {
    if (!generatedBody) return;
    try {
      const res = await fetch(`/api/body/${generatedBody.bodyId}/export?format=${format}`);
      if (!res.ok) throw new Error('Body export failed');
      const buf = await res.arrayBuffer();
      const mime = format === 'glb' ? 'model/gltf-binary' : 'application/json';
      const ext = format === 'glb' ? 'mesh.glb' : 'metadata.json';
      const blob = new Blob([buf], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${generatedBody.bodyId}_${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Body export failed.');
    }
  };

  const handleSwitchPose = async (pose: 'A_POSE' | 'T_POSE') => {
    if (!skeleton || skeleton.metadata.restPose === pose) return;
    setBusy(true);
    setErrorMsg(null);
    setGlbSummary(null);
    try {
      const res = await skeletonApi.switchRestPose(skeleton.metadata.skeletonId, pose);
      setSkeleton(res.skeleton);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rest pose switch failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateJointLimit = async (params: {
    jointId: string;
    axis: 'X' | 'Y' | 'Z';
    minDeg: number;
    maxDeg: number;
  }) => {
    if (!skeleton) return;
    try {
      await skeletonApi.updateJointLimit({
        skeletonId: skeleton.metadata.skeletonId,
        jointId: params.jointId,
        layer: activeLayer,
        axis: params.axis,
        minDeg: params.minDeg,
        maxDeg: params.maxDeg,
      });
      const updated = await skeletonApi.getSkeleton(skeleton.metadata.skeletonId);
      setSkeleton(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update joint limits.');
    }
  };

  const handleExport = async (format: 'glb' | 'gltf' | 'json') => {
    if (!skeleton) return;
    setErrorMsg(null);
    try {
      const target = activeLayer === 'anatomical' ? 'anatomical' : 'animation';
      const buf = await skeletonApi.fetchExportArrayBuffer(
        skeleton.metadata.skeletonId,
        format,
        target
      );
      const mime =
        format === 'glb'
          ? 'model/gltf-binary'
          : format === 'gltf'
            ? 'model/gltf+json'
            : 'application/json';
      const ext = format === 'json' ? 'metadata.json' : `${target}.${format}`;
      const blob = new Blob([buf], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${skeleton.metadata.skeletonId}_${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleVerifyGlb = async () => {
    if (!skeleton || !viewerRef.current) return;
    setVerifyingGlb(true);
    setErrorMsg(null);
    try {
      const target = activeLayer === 'anatomical' ? 'anatomical' : 'animation';
      const buf = await skeletonApi.fetchExportArrayBuffer(
        skeleton.metadata.skeletonId,
        'glb',
        target
      );
      const summary = await viewerRef.current.verifyGlbRoundTrip(buf);
      setGlbSummary(summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'GLB verification failed.');
    } finally {
      setVerifyingGlb(false);
    }
  };

  const handleSelectBone = (boneId: string | null) => {
    setSelectedBoneId(boneId);
    setSelectedJointId(null);
  };

  const handleSelectJoint = (jointId: string | null) => {
    setSelectedJointId(jointId);
    setSelectedBoneId(null);
  };

  const presets: Array<{ id: CameraPreset; label: string }> = [
    { id: 'front', label: 'Front' },
    { id: 'back', label: 'Back' },
    { id: 'left', label: 'Left' },
    { id: 'right', label: 'Right' },
    { id: 'top', label: 'Top' },
    { id: 'bottom', label: 'Bottom' },
    { id: 'iso', label: 'Iso' },
  ];

  const activeBones =
    skeleton && (activeLayer === 'anatomical' ? skeleton.anatomicalBones : skeleton.animationBones);
  const activeJoints =
    skeleton && (activeLayer === 'anatomical' ? skeleton.anatomicalJoints : skeleton.animationJoints);
  const selectedBone = selectedBoneId ? activeBones?.find((b) => b.id === selectedBoneId) : undefined;
  const selectedJoint = selectedJointId
    ? activeJoints?.find((j) => j.id === selectedJointId)
    : undefined;

  const mobileSheetTitle =
    mobileTab === 'configure'
      ? 'Configure Skeleton'
      : mobileTab === 'body'
        ? 'Human Body Generator'
        : mobileTab === 'hierarchy'
          ? 'Skeleton Hierarchy'
          : 'Inspector & Export';

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#07090e] text-slate-100">
      {/* Top Bar Contract: compact 44px mobile header expanding on desktop */}
      <header className="flex h-11 lg:h-12 shrink-0 items-center justify-between gap-4 lg:gap-8 border-b border-slate-800/90 bg-[#0b0f17] px-4 lg:px-5">
        <a
          href="/"
          className="font-display text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          OsteoRig Engine
        </a>

        <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-slate-400">
          <button
            type="button"
            onClick={() => {
              setActiveLayer('animation');
              setSelectedBoneId(null);
              setSelectedJointId(null);
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeLayer === 'animation'
                ? 'text-cyan-400 underline underline-offset-8'
                : 'hover:text-slate-100'
            }`}
          >
            Animation Rig
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveLayer('anatomical');
              setSelectedBoneId(null);
              setSelectedJointId(null);
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeLayer === 'anatomical'
                ? 'text-cyan-400 underline underline-offset-8'
                : 'hover:text-slate-100'
            }`}
          >
            Anatomical 206
          </button>
          <button
            type="button"
            onClick={() => setLeftTab('body')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              leftTab === 'body'
                ? 'text-cyan-400 underline underline-offset-8'
                : 'hover:text-slate-100'
            }`}
          >
            Body Generator
          </button>
          <button
            type="button"
            onClick={() => setLeftTab('hierarchy')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Hierarchy
          </button>
          <button
            type="button"
            onClick={() => setDocsOpen(true)}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            API &amp; MCP
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <label className="min-h-[34px] lg:min-h-0 cursor-pointer rounded-md border border-cyan-500/60 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/10 whitespace-nowrap">
            Import Character ZIP / GLB
            <input type="file" accept=".glb,.zip,model/gltf-binary,application/zip" className="hidden" onChange={handleImportOriginalGlb} />
          </label>
          {importedGlbScene && (
            <button type="button" onClick={handleClearOriginalGlb} className="min-h-[34px] lg:min-h-0 rounded-md border border-slate-700 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap">
              Unload GLB
            </button>
          )}
          {generatedBody && (
            <button
              type="button"
              onClick={() => handleExportBody('glb')}
              className="min-h-[34px] lg:min-h-0 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
            >
              Export Body GLB
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExport('glb')}
            disabled={!skeleton}
            className="min-h-[34px] lg:min-h-0 rounded-md bg-cyan-500 px-3 lg:px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Export Skeleton GLB
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 border-b border-rose-500/40 bg-rose-950/60 px-4 py-1.5 text-xs text-rose-200">
          <span className="truncate">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="shrink-0 font-mono text-[11px] text-rose-300 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile-First Workspace: Full-screen 3D stage on mobile, 3-column split on lg+ */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex w-[320px] shrink-0 flex-col border-r border-slate-800/90 bg-[#0b0f17]">
          <div className="grid grid-cols-3 gap-1 border-b border-slate-800/90 bg-slate-950/40 p-1.5">
            <button
              type="button"
              onClick={() => setLeftTab('generator')}
              className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                leftTab === 'generator'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Skeleton
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('body')}
              className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                leftTab === 'body'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Body
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('hierarchy')}
              className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                leftTab === 'hierarchy'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Hierarchy
            </button>
          </div>

          <div className="min-h-0 flex-1">
            {leftTab === 'generator' ? (
              <GeneratorPanel
                templates={templates}
                activeSkeletonId={skeleton?.metadata.skeletonId ?? null}
                busy={busy}
                onGenerate={handleGenerate}
                onAdapt={handleAdapt}
              />
            ) : leftTab === 'body' ? (
              <BodyGeneratorPanel
                templates={bodyTemplates}
                activeSkeletonId={skeleton?.metadata.skeletonId ?? null}
                generatedBody={generatedBody}
                busy={busy}
                onGenerateBody={handleGenerateBody}
                onExportBody={handleExportBody}
              />
            ) : (
              <HierarchyTreePanel
                skeleton={skeleton}
                activeLayer={activeLayer}
                selectedBoneId={selectedBoneId}
                selectedJointId={selectedJointId}
                onSelectBone={handleSelectBone}
                onSelectJoint={handleSelectJoint}
              />
            )}
          </div>
        </aside>

        {/* Full-bleed Interactive 3D Viewport (Primary Mobile Canvas) */}
        <main className="relative flex-1 min-w-0 min-h-0 overflow-hidden bg-[#07090e]">
          <ThreeJSkeletonViewer
            ref={viewerRef}
            skeleton={skeleton}
            generatedBody={generatedBody}
            bodyViewMode={bodyViewMode}
            activeLayer={activeLayer}
            boneStyle={boneStyle}
            showJointAxes={showJointAxes}
            showFloorGrid={showFloorGrid}
            projectionMode={projectionMode}
            selectedBoneId={selectedBoneId}
            selectedJointId={selectedJointId}
            onSelectBone={handleSelectBone}
            onSelectJoint={handleSelectJoint}
            glbPreviewScene={importedGlbScene}
          />


          {importedGlbScene && (
            <section className="absolute right-3 top-14 z-20 w-[min(92vw,330px)] rounded-xl border border-violet-400/30 bg-[#0b1020]/95 p-3 text-slate-100 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold tracking-wide text-violet-200">GLB ACTION TESTS</h2>
                  <p className="mt-0.5 text-[10px] text-slate-400">Moves the imported character rig</p>
                </div>
                <span className="rounded bg-violet-400/10 px-2 py-1 text-[9px] text-violet-200">{glbRestPoseRef.current.size} bones</span>
              </div>
              <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-500/5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-bold tracking-wide text-emerald-200">EMBEDDED ANIMATION LIBRARY</h3>
                  <span className="text-[10px] font-mono text-emerald-300">{glbAnimations.length} clips</span>
                </div>
                <input
                  type="search"
                  value={animationSearch}
                  onChange={(event) => setAnimationSearch(event.target.value)}
                  placeholder="Search 261 animations…"
                  className="mt-2 min-h-[36px] w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 text-[11px] text-slate-100 outline-none focus:border-emerald-400"
                />
                <select
                  value={selectedGlbAnimation}
                  onChange={(event) => setSelectedGlbAnimation(event.target.value)}
                  className="mt-2 min-h-[38px] w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] text-slate-100"
                >
                  {glbAnimations.filter((clip) => clip.name.toLowerCase().includes(animationSearch.toLowerCase())).map((clip) => (
                    <option key={clip.uuid} value={clip.name}>{clip.name}</option>
                  ))}
                </select>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" disabled={!selectedGlbAnimation || glbActionBusy} onClick={handlePlayEmbeddedAnimation} className="min-h-[38px] rounded-md bg-emerald-500 px-2 py-2 text-[11px] font-bold text-slate-950 disabled:opacity-40">▶ PLAY NATIVE CLIP</button>
                  <button type="button" disabled={!glbAnimations.length} onClick={handleStopEmbeddedAnimation} className="min-h-[38px] rounded-md border border-slate-600 px-2 py-2 text-[11px] font-semibold text-slate-200 disabled:opacity-40">■ STOP / RESET</button>
                </div>
              </div>
              <button type="button" disabled={glbActionBusy} onClick={handleRunAllGlbActions} className="mt-3 min-h-[40px] w-full rounded-lg bg-violet-500 px-3 py-2 text-xs font-bold text-white hover:bg-violet-400 disabled:cursor-wait disabled:opacity-50">
                {glbActionBusy ? 'TESTING ACTIONS…' : '▶ RUN ALL ACTION TESTS'}
              </button>
              <button type="button" disabled={glbActionBusy} onClick={handleExportAnimatedGlb} className="mt-2 min-h-[40px] w-full rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50">
                ↓ EXPORT ANIMATED GLB
              </button>
              <div className="mt-2 grid max-h-[48vh] grid-cols-3 gap-1.5 overflow-y-auto pr-1">
                {GLB_ACTIONS.map((action) => (
                  <button key={action} type="button" disabled={glbActionBusy} onClick={() => handleGlbAction(action)} className="min-h-[36px] rounded-md border border-slate-700 bg-slate-900/90 px-2 py-1.5 text-[10px] font-medium capitalize text-slate-200 hover:border-violet-400/60 hover:bg-violet-500/10 disabled:opacity-40">
                    {action === 'reset' ? 'Reset Pose' : action.replace('-', ' ')}
                  </button>
                ))}
              </div>
              <p aria-live="polite" className="mt-2 rounded-md bg-slate-950/80 px-2.5 py-2 text-[10px] leading-relaxed text-slate-300">{glbActionStatus}</p>
              <p className="mt-1 text-[9px] leading-relaxed text-slate-500">Native embedded clips above play the animation data shipped inside the imported GLB. Procedural tests below are separate experimental controls.</p>
            </section>
          )}

          {importedGlbReport && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[min(92vw,340px)] rounded-lg border border-cyan-500/30 bg-[#0b1220]/95 px-3 py-2 text-[10px] font-mono text-slate-200 shadow-xl">
              <div className="mb-1 text-[11px] font-semibold text-cyan-300">Imported Character · rig inspection</div>
              <div>{importedGlbReport.nodeCount} nodes · {importedGlbReport.meshCount} meshes · {importedGlbReport.skinnedMeshCount} skinned</div>
              <div>{importedGlbReport.jointCount} joints · {importedGlbReport.morphTargetMeshCount} morph-target meshes · {importedGlbReport.animationClipCount} clips</div>
              <div className="mt-1 flex flex-wrap gap-x-3">
                <span className={importedGlbReport.hasSkinAttributes ? 'text-emerald-300' : 'text-amber-300'}>Skin attributes: {importedGlbReport.hasSkinAttributes ? 'present' : 'missing'}</span>
                <span className={importedGlbReport.skinWeightsNormalized ? 'text-emerald-300' : 'text-amber-300'}>Weights: {importedGlbReport.skinWeightsNormalized ? 'normalized' : 'check required'}</span>
              </div>
              <div className={importedGlbReport.hasValidTransforms ? 'text-emerald-300' : 'text-rose-300'}>Transforms: {importedGlbReport.hasValidTransforms ? 'finite' : 'invalid'}</div>
            </div>
          )}

          {/* Top-Left Compact Spec Readout + Mobile Layer Switch */}
          {skeleton && (
            <div className="pointer-events-none absolute inset-x-3 top-2.5 flex items-start justify-between gap-2 lg:left-4 lg:right-auto lg:top-3">
              <div className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-mono tabular-nums text-slate-300">
                <span className="truncate">
                  {activeLayer === 'anatomical' ? 'Anatomical' : 'Anim Rig'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">
                  {activeLayer === 'anatomical'
                    ? `${skeleton.metadata.anatomicalBoneCount}b`
                    : `${skeleton.metadata.deformingBoneCount}b`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">{skeleton.metadata.proportions.heightCm.toFixed(0)}cm</span>
                {generatedBody && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-semibold">Body Mesh Active</span>
                  </>
                )}
              </div>

              {/* Mobile-only quick layer toggle in solid dark surface */}
              <div className="pointer-events-auto flex lg:hidden shrink-0 items-center rounded-md border border-slate-800 bg-[#0d1119] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveLayer('animation');
                    setSelectedBoneId(null);
                    setSelectedJointId(null);
                  }}
                  className={`min-h-[32px] rounded px-2.5 font-medium transition-colors whitespace-nowrap ${
                    activeLayer === 'animation'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400'
                  }`}
                >
                  Rig
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveLayer('anatomical');
                    setSelectedBoneId(null);
                    setSelectedJointId(null);
                  }}
                  className={`min-h-[32px] rounded px-2.5 font-medium transition-colors whitespace-nowrap ${
                    activeLayer === 'anatomical'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400'
                  }`}
                >
                  206
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Bottom Camera & Display Dock (horizontally scrollable on narrow mobile screens) */}
          <div className="pointer-events-auto absolute bottom-2.5 lg:bottom-4 left-1/2 flex w-[calc(100%-20px)] max-w-[960px] lg:w-auto -translate-x-1/2 flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed(!dockCollapsed)}
              className="mb-1 flex min-h-[32px] lg:min-h-0 items-center gap-1 rounded-t border border-b-0 border-slate-800 bg-[#0d1119] px-3 py-1 lg:py-0.5 text-[11px] lg:text-[10px] font-medium text-slate-400 hover:text-slate-100 whitespace-nowrap"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5 lg:h-3 lg:w-3" /> Viewport &amp; Body Controls
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5 lg:h-3 lg:w-3" /> Hide Controls
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="flex w-full lg:w-auto items-center gap-2 overflow-x-auto rounded-lg border border-slate-800 bg-[#0d1119] px-2.5 py-1.5 lg:px-3 lg:py-2 text-[11px]">
                {/* Body View Mode Selector */}
                {generatedBody && (
                  <div className="flex shrink-0 items-center gap-0.5 border-r border-slate-800 pr-2">
                    {(['overlay', 'mesh', 'transparent', 'skeleton'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBodyViewMode(m)}
                        className={`min-h-[36px] lg:min-h-0 rounded px-2 py-1 uppercase text-[10px] font-medium whitespace-nowrap ${
                          bodyViewMode === m
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}

                {/* Rest Pose Switch */}
                <div className="flex shrink-0 items-center gap-0.5 border-r border-slate-800 pr-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSwitchPose('A_POSE')}
                    className={`min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 whitespace-nowrap ${
                      skeleton?.metadata.restPose === 'A_POSE'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    A-Pose
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSwitchPose('T_POSE')}
                    className={`min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 whitespace-nowrap ${
                      skeleton?.metadata.restPose === 'T_POSE'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    T-Pose
                  </button>
                </div>

                {/* Camera Presets */}
                <div className="flex shrink-0 items-center gap-0.5 border-r border-slate-800 pr-2">
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => viewerRef.current?.setCameraPreset(p.id)}
                      className="min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 text-slate-300 hover:bg-slate-800 hover:text-slate-100 whitespace-nowrap"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Projection */}
                <div className="flex shrink-0 items-center gap-0.5 border-r border-slate-800 pr-2">
                  <button
                    type="button"
                    onClick={() => setProjectionMode('perspective')}
                    className={`min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 whitespace-nowrap ${
                      projectionMode === 'perspective'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Persp
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectionMode('orthographic')}
                    className={`min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 whitespace-nowrap ${
                      projectionMode === 'orthographic'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Ortho
                  </button>
                </div>

                {/* Bone Visual Style & Helpers */}
                <div className="flex shrink-0 items-center gap-1">
                  <select
                    value={boneStyle}
                    onChange={(e) => setBoneStyle(e.target.value as BoneVisualStyle)}
                    className="min-h-[36px] lg:min-h-0 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                    aria-label="Bone visual representation"
                  >
                    <option value="octahedral">Octahedral</option>
                    <option value="cylinder">Cylinders</option>
                    <option value="wireframe">Wireframe</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowJointAxes(!showJointAxes)}
                    className={`min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 whitespace-nowrap ${
                      showJointAxes
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Axes
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFloorGrid(!showFloorGrid)}
                    className={`min-h-[36px] lg:min-h-0 rounded px-2.5 lg:px-2 py-1 whitespace-nowrap ${
                      showFloorGrid
                        ? 'bg-slate-800 text-slate-200'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    Grid
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Desktop Right Inspector Sidebar */}
        <aside className="hidden lg:block w-[330px] shrink-0 border-l border-slate-800/90 bg-[#0b0f17]">
          <InspectorPanel
            skeleton={skeleton}
            activeLayer={activeLayer}
            selectedBoneId={selectedBoneId}
            selectedJointId={selectedJointId}
            glbSummary={glbSummary}
            verifyingGlb={verifyingGlb}
            onSelectBone={handleSelectBone}
            onSelectJoint={handleSelectJoint}
            onExport={handleExport}
            onVerifyGlb={handleVerifyGlb}
            onUpdateJointLimit={handleUpdateJointLimit}
          />
        </aside>
      </div>

      {/* Mobile Bottom Sheet Drawer (Configure / Body / Hierarchy / Inspect) */}
      {mobileTab !== 'viewport' && (
        <div className="lg:hidden">
          <div
            className="fixed inset-x-0 top-0 bottom-14 z-30 bg-black/55"
            onClick={() => setMobileTab('viewport')}
            aria-hidden="true"
          />
          <section
            aria-label={mobileSheetTitle}
            className="fixed inset-x-0 bottom-14 z-40 flex h-[74dvh] max-h-[74dvh] flex-col rounded-t-2xl border-t border-slate-800 bg-[#0b0f17] shadow-2xl"
          >
            <div className="mx-auto mt-2.5 mb-1.5 h-1 w-10 rounded-full bg-slate-700" />
            <div className="flex items-center justify-between border-b border-slate-800/90 px-4 pb-2.5">
              <h2 className="font-display text-sm font-semibold text-slate-100">
                {mobileSheetTitle}
              </h2>
              <button
                type="button"
                onClick={() => setMobileTab('viewport')}
                className="min-h-[36px] rounded px-3 text-xs font-medium text-cyan-400 hover:bg-slate-800 whitespace-nowrap"
              >
                Back to 3D
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {mobileTab === 'configure' && (
                <GeneratorPanel
                  templates={templates}
                  activeSkeletonId={skeleton?.metadata.skeletonId ?? null}
                  busy={busy}
                  onGenerate={handleGenerate}
                  onAdapt={handleAdapt}
                />
              )}
              {mobileTab === 'body' && (
                <BodyGeneratorPanel
                  templates={bodyTemplates}
                  activeSkeletonId={skeleton?.metadata.skeletonId ?? null}
                  generatedBody={generatedBody}
                  busy={busy}
                  onGenerateBody={handleGenerateBody}
                  onExportBody={handleExportBody}
                />
              )}
              {mobileTab === 'hierarchy' && (
                <HierarchyTreePanel
                  skeleton={skeleton}
                  activeLayer={activeLayer}
                  selectedBoneId={selectedBoneId}
                  selectedJointId={selectedJointId}
                  onSelectBone={(id) => {
                    handleSelectBone(id);
                    setMobileTab('inspect');
                  }}
                  onSelectJoint={(id) => {
                    handleSelectJoint(id);
                    setMobileTab('inspect');
                  }}
                />
              )}
              {mobileTab === 'inspect' && (
                <InspectorPanel
                  skeleton={skeleton}
                  activeLayer={activeLayer}
                  selectedBoneId={selectedBoneId}
                  selectedJointId={selectedJointId}
                  glbSummary={glbSummary}
                  verifyingGlb={verifyingGlb}
                  onSelectBone={handleSelectBone}
                  onSelectJoint={handleSelectJoint}
                  onExport={handleExport}
                  onVerifyGlb={handleVerifyGlb}
                  onUpdateJointLimit={handleUpdateJointLimit}
                  onOpenDocs={() => setDocsOpen(true)}
                />
              )}
            </div>
          </section>
        </div>
      )}

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Mobile workspace navigation"
        className="lg:hidden grid h-14 shrink-0 grid-cols-5 border-t border-slate-800/90 bg-[#0b0f17] z-40"
      >
        <button
          type="button"
          onClick={() => setMobileTab('viewport')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
            mobileTab === 'viewport' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Box className="h-[16px] w-[16px]" />
          <span>3D View</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab(mobileTab === 'configure' ? 'viewport' : 'configure')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
            mobileTab === 'configure' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="h-[16px] w-[16px]" />
          <span>Skeleton</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab(mobileTab === 'body' ? 'viewport' : 'body')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
            mobileTab === 'body' ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <User className="h-[16px] w-[16px]" />
          <span>Body Gen</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab(mobileTab === 'hierarchy' ? 'viewport' : 'hierarchy')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
            mobileTab === 'hierarchy' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <GitFork className="h-[16px] w-[16px]" />
          <span>Hierarchy</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab(mobileTab === 'inspect' ? 'viewport' : 'inspect')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
            mobileTab === 'inspect' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ClipboardCheck className="h-[16px] w-[16px]" />
          <span>Inspect</span>
        </button>
      </nav>

      <DocsAndMcpModal open={docsOpen} onClose={() => setDocsOpen(false)} />
    </div>
  );
}
