"""
OSTEORIG — Adult Male Character Prototype
Blender 4.2+
Creates a realistic-proportion adult male base-body sculpt from overlapping anatomical
ellipsoids, voxel-remeshes them into one continuous surface, assigns a neutral PBR
skin material, and exports preview renders + GLB.

IMPORTANT:
This is an isolated visual prototype. It does NOT yet bind to OSTEORIG's production
206-bone skeleton or replace the existing body/curve generator. Integration requires
mapping these region parameters to the real skeleton API.
Run:
  blender -b --python tools/generate_adult_male.py
Optional:
  blender -b --python tools/generate_adult_male.py -- --height 1.78 --output output/adult_male
"""
import bpy, math, os, sys, json
from mathutils import Vector

def args():
    a=sys.argv
    if "--" in a: a=a[a.index("--")+1:]
    else: a=[]
    out={"height":1.78,"output":"output/adult_male"}
    i=0
    while i<len(a):
        if a[i] in ("--height","--output") and i+1<len(a):
            out[a[i][2:]]=float(a[i+1]) if a[i]=="--height" else a[i+1]; i+=2
        else: i+=1
    return out

CFG=args()
H=max(1.55,min(2.05,CFG["height"]))
S=H/1.78
OUT=os.path.abspath(CFG["output"])
os.makedirs(OUT,exist_ok=True)

bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes,bpy.data.curves,bpy.data.materials):
    pass

def ellipsoid(name, loc, scale, rotation=(0,0,0), seg=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, location=tuple(v*S for v in loc))
    o=bpy.context.object; o.name=name
    o.scale=tuple(v*S for v in scale)
    o.rotation_euler=rotation
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o

# Z-up; front faces -Y. Dimensions are metres at 1.78 m stature.
parts=[]
def add(n,p,sc,rot=(0,0,0)): parts.append(ellipsoid(n,p,sc,rot))
# Pelvis and torso: broad shoulder taper, defined ribcage and abdomen.
add("Pelvis",(0,0,0.965),(0.185,0.112,0.145))
add("Lower abdomen",(0,-0.004,1.105),(0.165,0.105,0.155))
add("Abdominal wall",(0,-0.018,1.245),(0.158,0.105,0.145))
add("Ribcage",(0,0.004,1.405),(0.205,0.125,0.205))
add("Upper chest",(0,-0.018,1.505),(0.222,0.12,0.115))
add("Upper back",(0,0.055,1.405),(0.205,0.105,0.19))
# Shoulder girdle and neck.
for side in (-1,1):
    add("Deltoid",(side*0.235,0,1.515),(0.105,0.105,0.112),(0,side*0.10,side*0.10))
add("Neck",(0,0.005,1.665),(0.072,0.075,0.105))
add("Head",(0,-0.004,1.795),(0.096,0.102,0.128))
# Legs: gluteal masses, thighs, knees, calves, ankles and feet.
for side in (-1,1):
    x=side
    add("Gluteal",(x*0.112,0.065,0.955),(0.112,0.105,0.135))
    add("Hip transition",(x*0.112,0,0.875),(0.095,0.092,0.12))
    add("Thigh",(x*0.112,-0.002,0.705),(0.092,0.095,0.235),(0,x*0.015,0))
    add("Knee",(x*0.112,-0.006,0.455),(0.068,0.075,0.078))
    add("Calf",(x*0.112,0.018,0.265),(0.073,0.082,0.175))
    add("Ankle",(x*0.112,0.004,0.095),(0.048,0.052,0.07))
    add("Foot",(x*0.112,-0.075,0.055),(0.067,0.145,0.052))
# Arms in relaxed A-pose-like slight outward stance.
for side in (-1,1):
    x=side
    add("Upper arm",(x*0.315,0,1.355),(0.073,0.078,0.185),(0,x*0.12,x*0.04))
    add("Elbow",(x*0.385,0,1.155),(0.059,0.062,0.065))
    add("Forearm",(x*0.414,-0.002,0.985),(0.052,0.057,0.165),(0,x*-0.04,x*0.02))
    add("Wrist",(x*0.425,-0.004,0.815),(0.038,0.041,0.045))
    add("Palm",(x*0.43,-0.025,0.755),(0.052,0.032,0.072))
    # Four fingers and thumb are distinct masses before remeshing.
    for j in range(4):
        fx=x*(0.402+j*0.018)
        add("Finger",(fx,-0.04,0.685-abs(j-1.5)*0.006),(0.011,0.014,0.055))
    add("Thumb",(x*0.485,-0.018,0.748),(0.018,0.022,0.045),(0,x*0.45,x*0.25))

# Join and voxel-remesh for a single watertight base surface.
bpy.ops.object.select_all(action="DESELECT")
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.object.join()
body=bpy.context.object; body.name="OSTEORIG_AdultMale_BaseMesh"
rem=body.modifiers.new("Anatomical continuous surface","REMESH")
rem.mode="VOXEL"
rem.voxel_size=0.012*S
rem.use_smooth_shade=True
bpy.ops.object.modifier_apply(modifier=rem.name)
sm=body.modifiers.new("Surface relaxation","SMOOTH"); sm.factor=1.15; sm.iterations=4
bpy.ops.object.modifier_apply(modifier=sm.name)
for p in body.data.polygons: p.use_smooth=True

# Neutral skin material: deliberately restrained, easy to replace with calibrated textures.
mat=bpy.data.materials.new("OSTEORIG_Skin_Neutral_PBR"); mat.diffuse_color=(0.48,0.285,0.205,1)
mat.use_nodes=True
bs=mat.node_tree.nodes.get("Principled BSDF")
bs.inputs["Base Color"].default_value=(0.48,0.285,0.205,1)
bs.inputs["Roughness"].default_value=0.48
if "Subsurface Weight" in bs.inputs: bs.inputs["Subsurface Weight"].default_value=0.055
body.data.materials.clear(); body.data.materials.append(mat)

# Studio ground, camera, and softboxes.
def area(name,loc,power,size,target):
    bpy.ops.object.light_add(type="AREA",location=loc); l=bpy.context.object; l.name=name
    l.data.energy=power; l.data.shape="DISK"; l.data.size=size
    l.rotation_euler=(Vector(target)-l.location).to_track_quat("-Z","Y").to_euler()
area("Key softbox",(2,-3,2.8),420,2.0,(0,0,1))
area("Fill softbox",(-2,-2,1.8),260,2.2,(0,0,1))
area("Rim softbox",(0,1.5,2.4),500,1.5,(0,0,1))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-0.012))
floor=bpy.context.object; floor.name="StudioFloor"
fm=bpy.data.materials.new("Studio_Matte"); fm.diffuse_color=(0.055,0.065,0.08,1); floor.data.materials.append(fm)
bpy.ops.object.camera_add(location=(2.65,-4.5,1.42))
cam=bpy.context.object; cam.name="PreviewCamera"
cam.rotation_euler=(Vector((0,0,0.96))-cam.location).to_track_quat("-Z","Y").to_euler()
cam.data.type="ORTHO"; cam.data.ortho_scale=2.18
scene=bpy.context.scene; scene.camera=cam
scene.render.engine="CYCLES"; scene.cycles.samples=32
scene.render.resolution_x=900; scene.render.resolution_y=1200; scene.render.resolution_percentage=100
scene.world.color=(0.12,0.12,0.12)
scene.render.image_settings.file_format="PNG"
scene.render.filepath=os.path.join(OUT,"adult_male_preview.png")
scene.view_settings.view_transform="AgX"
# Save blend, render still, and export GLB.
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,"adult_male.blend"))
bpy.ops.render.render(write_still=True)
bpy.ops.object.select_all(action="DESELECT"); body.select_set(True); bpy.context.view_layer.objects.active=body
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,"adult_male.glb"),export_format="GLB",use_selection=True)
with open(os.path.join(OUT,"character_manifest.json"),"w") as f:
    json.dump({"name":"OSTEORIG Adult Male Prototype","height_m":H,"units":"meters","status":"visual_prototype_not_yet_bound_to_production_skeleton","mesh":"adult_male.glb"},f,indent=2)
print("OSTEORIG adult male prototype complete:",OUT)
