import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { BoneRecord, GeneratedSkeletonPackage, JointRecord } from '../engine/types';

export type CameraPreset = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'iso';
export type ProjectionMode = 'perspective' | 'orthographic';
export type SkeletonLayerView = 'animation' | 'anatomical';
export type BoneVisualStyle = 'octahedral' | 'cylinder' | 'wireframe';

export interface GlbVerificationSummary {
  byteLength: number;
  nodeCount: number;
  rootName: string;
  sampleBoneNames: string[];
  hasValidTransforms: boolean;
  verifiedAt: string;
}

export interface ThreeJSkeletonViewerProps {
  skeleton: GeneratedSkeletonPackage | null;
  generatedBody?: import('../engine/body/bodyTypes').GeneratedBodyPackage | null;
  bodyViewMode?: 'mesh' | 'skeleton' | 'overlay' | 'transparent';
  activeLayer: SkeletonLayerView;
  boneStyle: BoneVisualStyle;
  showJointAxes: boolean;
  showFloorGrid: boolean;
  projectionMode: ProjectionMode;
  selectedBoneId: string | null;
  selectedJointId: string | null;
  onSelectBone: (boneId: string | null) => void;
  onSelectJoint: (jointId: string | null) => void;
  glbPreviewScene?: THREE.Object3D | null;
}

export interface ThreeJSkeletonViewerHandle {
  setCameraPreset: (preset: CameraPreset) => void;
  refresh: () => void;
  verifyGlbRoundTrip: (glbBuffer: ArrayBuffer) => Promise<GlbVerificationSummary>;
}

// Module-level reusable math helpers (zero GC inside render loop)
const _headVec = new THREE.Vector3();
const _tailVec = new THREE.Vector3();
const _dirVec = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _midVec = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function computeFramedDistance(heightMeters: number, aspect: number): number {
  const baseDist = Math.max(1.15, heightMeters * 1.48);
  // Pull camera back in portrait mobile viewports so outstretched arms (T-Pose) fit cleanly
  if (aspect < 1) {
    const portraitMultiplier = Math.min(2.15, 1.08 / Math.max(0.45, aspect));
    return baseDist * portraitMultiplier;
  }
  return baseDist;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createOctahedralBoneGeometry(): THREE.BufferGeometry {
  // Normalized bone along +Y from 0 to 1, widest at Y = 0.18
  const w = 0.085;
  const k = 0.18;
  const vertices = new Float32Array([
    // Bottom pyramid (0 -> k)
    0, 0, 0,   -w, k, w,    w, k, w,
    0, 0, 0,    w, k, w,    w, k, -w,
    0, 0, 0,    w, k, -w,  -w, k, -w,
    0, 0, 0,   -w, k, -w,  -w, k, w,
    // Top pyramid (k -> 1)
    -w, k, w,   0, 1, 0,    w, k, w,
    w, k, w,    0, 1, 0,    w, k, -w,
    w, k, -w,   0, 1, 0,   -w, k, -w,
    -w, k, -w,  0, 1, 0,   -w, k, w,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  return geom;
}

export const ThreeJSkeletonViewer = forwardRef<
  ThreeJSkeletonViewerHandle,
  ThreeJSkeletonViewerProps
>(function ThreeJSkeletonViewer(props, ref) {
  const {
    skeleton,
    generatedBody,
    bodyViewMode = 'overlay',
    activeLayer,
    boneStyle,
    showJointAxes,
    showFloorGrid,
    projectionMode,
    selectedBoneId,
    selectedJointId,
    onSelectBone,
    onSelectJoint,
    glbPreviewScene,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSelectBoneRef = useRef(onSelectBone);
  const onSelectJointRef = useRef(onSelectJoint);
  onSelectBoneRef.current = onSelectBone;
  onSelectJointRef.current = onSelectJoint;

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    perspCam: THREE.PerspectiveCamera;
    orthoCam: THREE.OrthographicCamera;
    activeCam: THREE.Camera;
    controls: OrbitControls;
    skeletonGroup: THREE.Group;
    gridHelper: THREE.GridHelper;
    axesHelper: THREE.AxesHelper;
    clickableObjects: THREE.Object3D[];
    boneMeshMap: Map<string, THREE.Mesh>;
    jointMeshMap: Map<string, THREE.Mesh>;
    requestRender: () => void;
    transitionActive: boolean;
    camDistance: number;
    isSoftwareGl: boolean;
    disposeMaterials: THREE.Material[];
    disposeGeometries: THREE.BufferGeometry[];
  } | null>(null);

  // 1. Initialize WebGLRenderer & Scene ONCE
  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, mount.clientWidth);
    const height = Math.max(320, mount.clientHeight);
    const aspect = width / height;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07090e');
    scene.fog = new THREE.FogExp2('#07090e', 0.045);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Cameras (initial position adapts to mobile portrait aspect ratio)
    const initDist = computeFramedDistance(1.75, aspect);
    const perspCam = new THREE.PerspectiveCamera(42, aspect, 0.02, 100);
    perspCam.position.set(initDist * 0.52, 1.15, initDist * 0.9);

    const frustumSize = aspect < 1 ? 2.3 / Math.max(0.5, aspect) : 2.3;
    const orthoCam = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      0.01,
      100
    );
    orthoCam.position.copy(perspCam.position);

    const controls = new OrbitControls(perspCam, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.25;
    controls.maxDistance = 12;

    // 3-Point Studio Lighting + Hemisphere Fill
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#1e293b', 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 1.85);
    keyLight.position.set(2.8, 4.2, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.95);
    rimLight.position.set(-2.5, 2.4, -3.0);
    scene.add(rimLight);

    // Calibrated 1m floor grid & coordinate triad
    const gridHelper = new THREE.GridHelper(6, 24, '#1e293b', '#0f172a');
    gridHelper.position.y = 0;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(0.35);
    axesHelper.position.set(-0.9, 0.002, -0.9);
    scene.add(axesHelper);

    // Subtle ground receiver plane
    const groundGeo = new THREE.CircleGeometry(2.6, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.92,
      metalness: 0.05,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.001;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const skeletonGroup = new THREE.Group();
    skeletonGroup.name = 'OsteoRig_Viewport_Root';
    scene.add(skeletonGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, perspCam);
    }

    // Coalesced on-demand render scheduler with software-WebGL fence pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const ctxObj = {
      scene,
      renderer,
      perspCam,
      orthoCam,
      activeCam: perspCam as THREE.Camera,
      controls,
      skeletonGroup,
      gridHelper,
      axesHelper,
      clickableObjects: [] as THREE.Object3D[],
      boneMeshMap: new Map<string, THREE.Mesh>(),
      jointMeshMap: new Map<string, THREE.Mesh>(),
      requestRender: () => {},
      transitionActive: false,
      camDistance: 2.6,
      isSoftwareGl,
      disposeMaterials: [] as THREE.Material[],
      disposeGeometries: [] as THREE.BufferGeometry[],
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        if (ctxObj.transitionActive) {
          const cam = ctxObj.activeCam;
          cam.position.x = THREE.MathUtils.damp(cam.position.x, _camGoalPos.x, 8, dt);
          cam.position.y = THREE.MathUtils.damp(cam.position.y, _camGoalPos.y, 8, dt);
          cam.position.z = THREE.MathUtils.damp(cam.position.z, _camGoalPos.z, 8, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 8, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 8, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 8, dt);

          const distRemain = cam.position.distanceTo(_camGoalPos) + controls.target.distanceTo(_camGoalTarget);
          if (distRemain < 0.004) {
            cam.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            ctxObj.transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, ctxObj.activeCam);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    ctxObj.requestRender = requestRender;
    sceneCtxRef.current = ctxObj;

    controls.addEventListener('start', () => {
      ctxObj.transitionActive = false;
    });
    controls.addEventListener('change', requestRender);

    // Raycast selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const tapSlopPx = e.pointerType === 'touch' ? 12 : 5;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > tapSlopPx) return; // Dragging orbit, not tap/click
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, ctxObj.activeCam);
      const hits = raycaster.intersectObjects(ctxObj.clickableObjects, false);
      if (hits.length === 0) return;

      const hit = hits[0].object;
      if (hit.userData.kind === 'joint') {
        onSelectJointRef.current(hit.userData.id);
      } else if (hit.userData.kind === 'bone') {
        onSelectBoneRef.current(hit.userData.id);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for clean responsive container fitting
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
        const asp = w / h;
        perspCam.aspect = asp;
        perspCam.updateProjectionMatrix();

        const fSize = asp < 1 ? 2.3 / Math.max(0.5, asp) : 2.3;
        orthoCam.left = (-fSize * asp) / 2;
        orthoCam.right = (fSize * asp) / 2;
        orthoCam.top = fSize / 2;
        orthoCam.bottom = -fSize / 2;
        orthoCam.updateProjectionMatrix();

        renderer.setSize(w, h);
        requestRender();
      }
    });
    ro.observe(mount);

    requestRender();

    return () => {
      ro.disconnect();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      for (const g of ctxObj.disposeGeometries) g.dispose();
      for (const m of ctxObj.disposeMaterials) m.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneCtxRef.current = null;
    };
  }, []);

  // 2. Projection mode switching (Perspective <-> Orthographic)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const prevCam = ctx.activeCam;
    const targetCam = projectionMode === 'orthographic' ? ctx.orthoCam : ctx.perspCam;
    if (prevCam !== targetCam) {
      targetCam.position.copy(prevCam.position);
      targetCam.quaternion.copy(prevCam.quaternion);
      ctx.activeCam = targetCam;
      ctx.controls.object = targetCam;
      ctx.controls.update();
      ctx.requestRender();
    }
  }, [projectionMode]);

  // 3. Grid visibility
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    ctx.gridHelper.visible = showFloorGrid;
    ctx.axesHelper.visible = showFloorGrid;
    ctx.requestRender();
  }, [showFloorGrid]);

  // 4. Build / Rebuild Skeleton 3D Geometry from actual generated skeleton data
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    // Clear previous meshes & dispose buffers
    while (ctx.skeletonGroup.children.length > 0) {
      ctx.skeletonGroup.remove(ctx.skeletonGroup.children[0]);
    }
    for (const g of ctx.disposeGeometries) g.dispose();
    for (const m of ctx.disposeMaterials) m.dispose();
    ctx.disposeGeometries = [];
    ctx.disposeMaterials = [];
    ctx.clickableObjects = [];
    ctx.boneMeshMap.clear();
    ctx.jointMeshMap.clear();

    // When an original GLB is loaded, display that asset directly and do not
    // overlay the separate procedural skeleton/body. This keeps the source rig
    // visually authoritative until an explicit retarget map exists.
    if (glbPreviewScene) {
      ctx.skeletonGroup.add(glbPreviewScene);
      ctx.skeletonGroup.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(glbPreviewScene);
      if (!bounds.isEmpty()) {
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        const distance = Math.max(1.8, Math.max(size.x, size.y, size.z) * 2.15);
        ctx.controls.target.copy(center);
        ctx.camDistance = distance;
        ctx.perspCam.position.set(center.x + distance * 0.52, center.y + size.y * 0.18, center.z + distance * 0.9);
        ctx.orthoCam.position.copy(ctx.perspCam.position);
        ctx.controls.update();
      }
      ctx.requestRender();
      return;
    }

    if (!skeleton) {
      ctx.requestRender();
      return;
    }

    const bones: BoneRecord[] =
      activeLayer === 'anatomical' ? skeleton.anatomicalBones : skeleton.animationBones;
    const joints: JointRecord[] =
      activeLayer === 'anatomical' ? skeleton.anatomicalJoints : skeleton.animationJoints;

    const octGeo = createOctahedralBoneGeometry();
    const cylGeo = new THREE.CylinderGeometry(0.012, 0.016, 1, 10);
    cylGeo.translate(0, 0.5, 0);
    const jointSphereGeo = new THREE.SphereGeometry(1, 14, 12);
    ctx.disposeGeometries.push(octGeo, cylGeo, jointSphereGeo);

    const linePositions: number[] = [];

    for (const b of bones) {
      _headVec.set(b.headPosition[0], b.headPosition[1], b.headPosition[2]);
      _tailVec.set(b.tailPosition[0], b.tailPosition[1], b.tailPosition[2]);
      _dirVec.subVectors(_tailVec, _headVec);
      const len = Math.max(0.004, _dirVec.length());
      _dirVec.normalize();
      _quat.setFromUnitVectors(_upVec, _dirVec);

      linePositions.push(
        b.headPosition[0], b.headPosition[1], b.headPosition[2],
        b.tailPosition[0], b.tailPosition[1], b.tailPosition[2]
      );

      if ((!generatedBody || bodyViewMode !== 'mesh') && boneStyle !== 'wireframe') {
        const isSelected = b.id === selectedBoneId;
        const baseColor = isSelected
          ? '#f59e0b'
          : b.isHelper
            ? '#64748b'
            : activeLayer === 'anatomical'
              ? '#cbd5e1'
              : '#94a3b8';

        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          roughness: isSelected ? 0.25 : 0.45,
          metalness: isSelected ? 0.35 : 0.15,
          emissive: isSelected ? '#78350f' : '#000000',
        });
        ctx.disposeMaterials.push(mat);

        const mesh = new THREE.Mesh(
          boneStyle === 'octahedral' ? octGeo : cylGeo,
          mat
        );
        mesh.position.copy(_headVec);
        mesh.quaternion.copy(_quat);

        const thickness =
          boneStyle === 'octahedral'
            ? Math.max(0.08, Math.min(0.45, len * 1.15))
            : Math.max(0.4, Math.min(1.8, len * 4.5));
        mesh.scale.set(
          boneStyle === 'octahedral' ? len * 0.95 : thickness,
          len,
          boneStyle === 'octahedral' ? len * 0.95 : thickness
        );

        mesh.castShadow = !ctx.isSoftwareGl;
        mesh.receiveShadow = !ctx.isSoftwareGl;
        mesh.userData = { kind: 'bone', id: b.id, bone: b };

        ctx.skeletonGroup.add(mesh);
        ctx.clickableObjects.push(mesh);
        ctx.boneMeshMap.set(b.id, mesh);
      }
    }

    // Centerline skeletal wire overlay (always crisp for wireframe mode or subtle anatomical guide)
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: boneStyle === 'wireframe' ? '#38bdf8' : '#334155',
      transparent: boneStyle !== 'wireframe',
      opacity: boneStyle === 'wireframe' ? 1.0 : 0.55,
    });
    ctx.disposeGeometries.push(lineGeo);
    ctx.disposeMaterials.push(lineMat);
    if (!generatedBody || bodyViewMode !== 'mesh') {
      ctx.skeletonGroup.add(new THREE.LineSegments(lineGeo, lineMat));
    }

    // Render Joints + optional Joint Local Axes
    for (const j of (generatedBody && bodyViewMode === 'mesh' ? [] : joints)) {
      const isSelected = j.id === selectedJointId;
      const radius = activeLayer === 'anatomical' ? 0.0085 : isSelected ? 0.022 : 0.015;
      const color = isSelected
        ? '#f59e0b'
        : j.category === 'ball_and_socket'
          ? '#06b6d4'
          : j.category === 'hinge'
            ? '#38bdf8'
            : '#64748b';

      const jMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.28,
        metalness: 0.35,
        emissive: isSelected ? '#92400e' : '#082f49',
        emissiveIntensity: isSelected ? 0.7 : 0.25,
      });
      ctx.disposeMaterials.push(jMat);

      const jMesh = new THREE.Mesh(jointSphereGeo, jMat);
      jMesh.position.set(j.position[0], j.position[1], j.position[2]);
      jMesh.scale.setScalar(radius);
      jMesh.userData = { kind: 'joint', id: j.id, joint: j };
      ctx.skeletonGroup.add(jMesh);
      ctx.clickableObjects.push(jMesh);
      ctx.jointMeshMap.set(j.id, jMesh);

      if (showJointAxes || isSelected) {
        const axisLen = isSelected ? 0.11 : 0.05;
        const axisGroup = new THREE.Group();
        axisGroup.position.set(j.position[0], j.position[1], j.position[2]);
        axisGroup.quaternion.set(
          j.orientation[0],
          j.orientation[1],
          j.orientation[2],
          j.orientation[3]
        );
        const axHelper = new THREE.AxesHelper(axisLen);
        axisGroup.add(axHelper);
        ctx.skeletonGroup.add(axisGroup);
      }
    }

    // Build the body as a real THREE.SkinnedMesh, using the exact glTF joint table.
    if (generatedBody && bodyViewMode !== 'skeleton') {
      const isTransparent = bodyViewMode === 'transparent';
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let vertexOffset = 0;
      for (const primitive of generatedBody.meshData.primitives) {
        const primitiveVertexCount = primitive.positions.length / 3;
        positions.push(...primitive.positions);
        normals.push(...primitive.normals);
        uvs.push(...primitive.uvs);
        for (const index of primitive.indices) indices.push(index + vertexOffset);
        vertexOffset += primitiveVertexCount;
      }

      if (vertexOffset !== generatedBody.meshData.vertexCount ||
          generatedBody.meshData.joints0.length !== vertexOffset * 4 ||
          generatedBody.meshData.weights0.length !== vertexOffset * 4) {
        throw new Error('Generated body skin attributes do not match the combined mesh vertex count.');
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(generatedBody.meshData.joints0, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(generatedBody.meshData.weights0, 4));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      ctx.disposeGeometries.push(geometry);

      // Build the full animation-bone hierarchy; skin joints reference this stable ordered array.
      const rigBones = generatedBody.skinRig.nodes.map((node) => {
        const bone = new THREE.Bone();
        bone.name = node.name;
        bone.position.fromArray(node.translation);
        bone.quaternion.fromArray(node.rotation);
        bone.scale.fromArray(node.scale);
        return bone;
      });
      generatedBody.skinRig.nodes.forEach((node, index) => {
        if (node.parentIndex === null) {
          ctx.skeletonGroup.add(rigBones[index]);
        } else {
          const parent = rigBones[node.parentIndex];
          if (!parent || node.parentIndex === index) {
            throw new Error(`Generated skin rig contains an invalid parent index for '${node.name}'.`);
          }
          parent.add(rigBones[index]);
        }
      });
      ctx.skeletonGroup.updateMatrixWorld(true);

      const skinJoints = generatedBody.skinRig.jointNodeIndices.map((nodeIndex) => {
        const bone = rigBones[nodeIndex];
        if (!bone) throw new Error(`Generated skin joint node ${nodeIndex} does not exist.`);
        return bone;
      });
      const inverseBindMatrices = generatedBody.skinRig.inverseBindMatrices.map((matrix) => {
        if (matrix.length !== 16) throw new Error('Generated skin rig contains an invalid inverse bind matrix.');
        return new THREE.Matrix4().fromArray(matrix);
      });
      const skin = new THREE.Skeleton(skinJoints, inverseBindMatrices);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#c99f83',
        roughness: 0.72,
        metalness: 0,
        transparent: isTransparent,
        opacity: isTransparent ? 0.34 : 1,
        side: THREE.DoubleSide,
      });
      ctx.disposeMaterials.push(bodyMat);

      const bodyMesh = new THREE.SkinnedMesh(geometry, bodyMat);
      bodyMesh.name = `SkinnedBody_${generatedBody.bodyId}`;
      bodyMesh.bindMode = 'attached';
      bodyMesh.bind(skin, new THREE.Matrix4());
      bodyMesh.castShadow = !ctx.isSoftwareGl && !isTransparent;
      bodyMesh.receiveShadow = !ctx.isSoftwareGl;
      ctx.skeletonGroup.add(bodyMesh);
    }

    // Center camera target vertically on skeleton mid-height
    const midY = skeleton.metadata.proportions.heightMeters * 0.52;
    _midVec.set(0, midY, 0);
    if (!ctx.transitionActive) {
      ctx.controls.target.copy(_midVec);
    }
    ctx.camDistance = Math.max(1.2, skeleton.metadata.proportions.heightMeters * 1.45);
    ctx.requestRender();
  }, [skeleton, generatedBody, glbPreviewScene, bodyViewMode, activeLayer, boneStyle, showJointAxes, selectedBoneId, selectedJointId]);

  useImperativeHandle(ref, () => ({
    refresh() {
      sceneCtxRef.current?.requestRender();
    },

    setCameraPreset(preset: CameraPreset) {
      const ctx = sceneCtxRef.current;
      if (!ctx) return;
      const h = skeleton?.metadata.proportions.heightMeters ?? 1.75;
      const midY = h * 0.52;
      const dist = computeFramedDistance(h, ctx.perspCam.aspect);
      _camGoalTarget.set(0, midY, 0);

      switch (preset) {
        case 'front':
          _camGoalPos.set(0, midY, dist);
          break;
        case 'back':
          _camGoalPos.set(0, midY, -dist);
          break;
        case 'left':
          // Character's left is +X
          _camGoalPos.set(dist, midY, 0);
          break;
        case 'right':
          _camGoalPos.set(-dist, midY, 0);
          break;
        case 'top':
          _camGoalPos.set(0, midY + dist, 0.01);
          break;
        case 'bottom':
          _camGoalPos.set(0, Math.max(0.05, midY - dist), 0.01);
          break;
        case 'iso':
        default:
          _camGoalPos.set(dist * 0.6, midY + h * 0.16, dist * 0.92);
          break;
      }

      ctx.transitionActive = true;
      ctx.requestRender();
    },

    async verifyGlbRoundTrip(glbBuffer: ArrayBuffer): Promise<GlbVerificationSummary> {
      const loader = new GLTFLoader();
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        loader.parse(glbBuffer, '', resolve, reject);
      });

      const nodeNames: string[] = [];
      let allFinite = true;
      gltf.scene.traverse((obj) => {
        if (obj.name) nodeNames.push(obj.name);
        if (
          !Number.isFinite(obj.position.x) ||
          !Number.isFinite(obj.position.y) ||
          !Number.isFinite(obj.position.z) ||
          !Number.isFinite(obj.quaternion.w)
        ) {
          allFinite = false;
        }
      });

      return {
        byteLength: glbBuffer.byteLength,
        nodeCount: nodeNames.length,
        rootName: gltf.scene.children[0]?.name ?? 'root',
        sampleBoneNames: nodeNames.slice(0, 10),
        hasValidTransforms: allFinite && nodeNames.length > 0,
        verifiedAt: new Date().toISOString(),
      };
    },
  }), [skeleton]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none cursor-crosshair overflow-hidden bg-[#07090e]"
      aria-label="Interactive Three.js 3D Skeleton Viewport"
    />
  );
});
