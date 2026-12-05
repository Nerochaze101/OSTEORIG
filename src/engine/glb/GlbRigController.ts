import * as THREE from 'three';

export const GLB_ACTIONS = [
  'idle','walk','run','jog','sprint','jump','hop','squat','crouch','kneel','sit','stand',
  'wave','clap','point','thumbs-up','arms-up','stretch','turn-left','turn-right','bow',
  'dance','kick','punch','throw','catch','push','pull','salute','shrug','reset',
] as const;
export type GlbAction = typeof GLB_ACTIONS[number];
export type RestPoseMap = Map<THREE.Bone, THREE.Quaternion>;
type Role = 'pelvis'|'spine'|'head'|'clavicle'|'upperArm'|'forearm'|'hand'|'finger'|'indexFinger'|'thumb'|'thigh'|'calf'|'foot'|'ball';
const ROLE_PATTERNS: Record<Role, RegExp> = {
  pelvis: /^pelvis$/i,
  spine: /^(?:spine(?:[_ .:-].*)?|chest|torso)$/i,
  head: /^(?:head|neck(?:[_ .:-].*)?)$/i,
  clavicle: /^clavicle(?:[_ .:-].*)?$/i,
  upperArm: /^(?:upperarm|upper_arm|arm_upper|humerus)(?:[_ .:-].*)?$/i,
  forearm: /^(?:lowerarm|lower_arm|forearm)(?:[_ .:-].*)?$/i,
  hand: /^(?:hand|wrist)(?:[_ .:-].*)?$/i,
  finger: /^(?:thumb|index|middle|ring|pinky)(?:[_ .:-].*)?$/i,
  indexFinger: /^index(?:[_ .:-].*)?$/i,
  thumb: /^thumb(?:[_ .:-].*)?$/i,
  thigh: /^(?:thigh|upperleg|upper_leg|upleg|femur)(?:[_ .:-].*)?$/i,
  calf: /^(?:calf|shin|lowerleg|lower_leg|leg_lower)(?:[_ .:-].*)?$/i,
  foot: /^(?:foot|ankle)(?:[_ .:-].*)?$/i,
  ball: /^ball(?:[_ .:-].*)?$/i,
};
function sideOf(name:string):'left'|'right'|null {
  const v=name.toLowerCase();
  if(/(?:^|[_ .:-])(?:l|left)$/.test(v)||/(?:^|[_ .:-])left(?:[_ .:-]|$)/.test(v))return 'left';
  if(/(?:^|[_ .:-])(?:r|right)$/.test(v)||/(?:^|[_ .:-])right(?:[_ .:-]|$)/.test(v))return 'right';
  return null;
}
function bonesFor(bones:THREE.Bone[],side:'left'|'right'|null,role:Role):THREE.Bone[] {
  return bones.filter(b=>ROLE_PATTERNS[role].test(b.name.replace(/\.\d+$/,''))&&(side===null||sideOf(b.name)===side));
}
function targetWorldRotation(rest:THREE.Quaternion,axis:THREE.Vector3,degrees:number) {
  return new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(),THREE.MathUtils.degToRad(degrees)).multiply(rest.clone());
}
export function buildGlbActionTargets(root:THREE.Object3D,restPose:RestPoseMap,action:GlbAction|string,phase=0):Map<THREE.Bone,THREE.Quaternion> {
  for(const [bone,q] of restPose)bone.quaternion.copy(q);
  root.updateMatrixWorld(true);
  const bones=[...restPose.keys()], restWorld=new Map<THREE.Bone,THREE.Quaternion>();
  const worldDelta=new Map<THREE.Bone,THREE.Quaternion>(), targets=new Map<THREE.Bone,THREE.Quaternion>();
  const desiredWorld=new Map<THREE.Bone,THREE.Quaternion>();
  const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1);
  for(const b of bones){restWorld.set(b,b.getWorldQuaternion(new THREE.Quaternion()));targets.set(b,b.quaternion.clone());}
  const set=(side:'left'|'right'|null,role:Role,axis:THREE.Vector3,deg:number)=>{
    for(const b of bonesFor(bones,side,role)){
      const q=new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(),THREE.MathUtils.degToRad(deg));
      worldDelta.set(b,q);
    }
  };
  const both=(role:Role,axis:THREE.Vector3,left:number,right=-left)=>{set('left',role,axis,left);set('right',role,axis,right);};
  const wave=Math.sin(phase), cycle=Math.sin(phase), bounce=Math.max(0,Math.sin(phase));
  switch(action){
    case 'idle':
      set(null,'spine',X,1.5+1.5*wave);set(null,'head',X,-1.2-1.2*wave);
      both('upperArm',Z,-3,3);break;
    case 'walk': case 'jog': case 'run': case 'sprint': {
      const scale=action==='walk'?1:action==='jog'?1.25:action==='run'?1.65:2.05;
      const stride=cycle*28*scale;
      both('thigh',X,stride,-stride);
      both('calf',X,-Math.max(0,Math.sin(phase+Math.PI/2))*42*scale,-Math.max(0,Math.sin(phase+Math.PI/2+Math.PI))*42*scale);
      both('foot',X,-Math.max(0,-cycle)*12, -Math.max(0,cycle)*12);
      both('ball',X,Math.max(0,cycle)*18,Math.max(0,-cycle)*18);
      both('upperArm',X,-stride*.72,stride*.72);both('forearm',X,18*scale,18*scale);
      set(null,'pelvis',Z,Math.sin(phase*2)*2.5);set(null,'spine',Z,Math.sin(phase)*2);
      break;
    }
    case 'jump': case 'hop':
      both('thigh',X,-18-8*bounce,-18-8*bounce);both('calf',X,28+18*bounce,28+18*bounce);
      both('foot',X,-12,-12);both('upperArm',Z,-55-12*bounce,55+12*bounce);
      set(null,'spine',X,-8);break;
    case 'squat': case 'crouch':
      both('thigh',X,action==='squat'?48:34,action==='squat'?48:34);both('calf',X,-82,-82);
      set(null,'spine',X,action==='squat'?12:18);both('upperArm',X,-12,12);break;
    case 'kneel':
      set('left','thigh',X,82);set('left','calf',X,-88);set('right','thigh',X,-18);set('right','calf',X,25);
      set(null,'spine',X,8);break;
    case 'sit':
      both('thigh',X,82,82);both('calf',X,-88,-88);set(null,'spine',X,-5);break;
    case 'stand': break;
    case 'wave':
      set('right','upperArm',Z,68);set('right','forearm',Y,62+10*wave);set('right','hand',X,-12+8*wave);
      set('right','finger',X,12);break;
    case 'clap':
      both('upperArm',Z,-28,28);both('forearm',Y,18,-18);both('hand',Y,8,-8);break;
    case 'point':
      set('right','upperArm',Z,32);set('right','forearm',Y,8);set('right','finger',X,55);set('right','indexFinger',X,0);break;
    case 'thumbs-up':
      set('right','upperArm',Z,24);set('right','forearm',Y,35);set('right','finger',X,65);set('right','thumb',X,-35);break;
    case 'arms-up':
      both('upperArm',Z,-72,72);both('forearm',Y,-8,8);break;
    case 'stretch':
      both('upperArm',Z,-155,155);both('forearm',Y,12,-12);set(null,'spine',X,-8);break;
    case 'turn-left': case 'turn-right':
      set(null,'pelvis',Y,action==='turn-left'?45:-45);set(null,'spine',Y,action==='turn-left'?35:-35);
      set(null,'head',Y,action==='turn-left'?18:-18);break;
    case 'bow':
      set(null,'spine',X,42);set(null,'head',X,18);both('upperArm',X,12,-12);break;
    case 'dance':
      set(null,'spine',Y,18*wave);set(null,'pelvis',Y,-12*wave);set(null,'head',Y,-12*wave);
      both('upperArm',Z,-58-18*wave,58+18*wave);both('forearm',Y,38*wave,-38*wave);
      both('thigh',X,16*cycle,-16*cycle);break;
    case 'kick':
      set('right','thigh',X,-72);set('right','calf',X,18);set('left','thigh',X,12);set('left','calf',X,-12);
      set('left','upperArm',Z,-25);set('right','upperArm',Z,25);break;
    case 'punch':
      set('right','upperArm',Z,28);set('right','forearm',Y,8);set('left','upperArm',Z,-12);set('left','forearm',Y,65);break;
    case 'throw':
      set('right','upperArm',Z,92);set('right','forearm',Y,-72);set('right','hand',X,18);set(null,'spine',Y,-18);break;
    case 'catch':
      both('upperArm',Z,-42,42);both('forearm',Y,58,-58);both('hand',X,-12,12);break;
    case 'push':
      both('upperArm',Z,-32,32);both('forearm',Y,12,-12);set(null,'spine',X,-12);break;
    case 'pull':
      both('upperArm',Z,-22,22);both('forearm',Y,-82,82);set(null,'spine',X,12);break;
    case 'salute':
      set('right','upperArm',Z,48);set('right','forearm',Y,82);set('right','hand',X,-18);break;
    case 'shrug':
      both('clavicle',Z,-10,10);both('upperArm',Z,-24,24);set(null,'head',Z,8*wave);break;
    case 'reset': default: break;
  }
  // Convert desired world rotations into local rotations in parent-first order.
  for(const bone of bones){
    const parent=bone.parent as THREE.Bone|null;
    const parentWorld=parent&&(parent as THREE.Bone).isBone
      ? desiredWorld.get(parent as THREE.Bone)??parent.getWorldQuaternion(new THREE.Quaternion())
      : parent?.getWorldQuaternion(new THREE.Quaternion())??new THREE.Quaternion();
    const delta=worldDelta.get(bone);
    const world=delta?delta.clone().multiply(restWorld.get(bone)!):parentWorld.clone().multiply(bone.quaternion.clone());
    if(delta)targets.set(bone,parentWorld.clone().invert().multiply(world));
    desiredWorld.set(bone,world);
  }
  return targets;
}

/**
 * Bake the procedural rig actions into reusable Three.js animation clips.
 * Cyclic clips contain a full loop; pose actions blend in, hold briefly, then return to rest.
 */
export function buildGlbAnimationClips(
  root: THREE.Object3D,
  restPose: RestPoseMap,
  sampleCount = 24,
): THREE.AnimationClip[] {
  const cyclic = new Set<GlbAction>(['idle','walk','jog','run','sprint','dance']);
  return GLB_ACTIONS.filter((action) => action !== 'reset' && action !== 'stand').map((action) => {
    const times: number[] = [];
    const samples = new Map<THREE.Bone, number[]>();
    for (const bone of restPose.keys()) samples.set(bone, []);
    const frames = cyclic.has(action as GlbAction) ? sampleCount + 1 : 4;
    const duration = cyclic.has(action as GlbAction) ? 2 : 1.4;
    for (let frame = 0; frame < frames; frame++) {
      const t = frame / (frames - 1);
      times.push(t * duration);
      const phase = t * Math.PI * 2;
      const targets = buildGlbActionTargets(root, restPose, action, phase);
      for (const [bone, rest] of restPose) {
        const target = targets.get(bone) ?? rest;
        let q: THREE.Quaternion;
        if (cyclic.has(action as GlbAction)) {
          q = target.clone();
        } else {
          const blend = frame === 0 || frame === 3 ? 0 : frame === 1 ? 1 : 1;
          q = rest.clone().slerp(target, blend);
        }
        samples.get(bone)!.push(q.x, q.y, q.z, q.w);
      }
    }
    const tracks = [...samples].map(([bone, values]) =>
      new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, values),
    );
    return new THREE.AnimationClip(action, duration, tracks);
  });
}

export function inspectGlbRig(root:THREE.Object3D):{
  boneCount:number;skinnedMeshCount:number;missingParentBones:string[];duplicateNames:string[];
  namedRoles:Record<string,string[]>;unmappedBones:string[];
}{
  const bones:THREE.Bone[]=[];let skinnedMeshCount=0;
  root.traverse(o=>{if((o as THREE.Bone).isBone)bones.push(o as THREE.Bone);if((o as THREE.SkinnedMesh).isSkinnedMesh)skinnedMeshCount++;});
  const counts=new Map<string,number>();for(const b of bones)counts.set(b.name,(counts.get(b.name)??0)+1);
  const roles=Object.keys(ROLE_PATTERNS) as Role[],namedRoles:Record<string,string[]>={};
  for(const role of roles)namedRoles[role]=bonesFor(bones,null,role).map(b=>b.name);
  const mapped=new Set(roles.flatMap(r=>bonesFor(bones,null,r)));
  return {boneCount:bones.length,skinnedMeshCount,
    missingParentBones:bones.filter(b=>b.parent&&b.parent.type==='Bone'&&!bones.includes(b.parent as THREE.Bone)).map(b=>b.name),
    duplicateNames:[...counts].filter(([,n])=>n>1).map(([name])=>name),namedRoles,
    unmappedBones:bones.filter(b=>!mapped.has(b)).map(b=>b.name)};
}
