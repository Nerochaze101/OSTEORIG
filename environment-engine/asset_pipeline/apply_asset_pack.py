"""Apply downloaded Poly Haven PBR maps and HDR lighting to the classroom scene."""
import bpy,json,os,sys
from pathlib import Path
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
if len(args)<2: raise SystemExit("usage: apply_asset_pack.py -- <blend-file> <asset-pack-dir>")
blend_path,pack_dir=args[0],Path(args[1])
manifest=json.loads((pack_dir/"manifest.json").read_text(encoding="utf-8"))
bpy.ops.wm.open_mainfile(filepath=blend_path)
def load_image(path):
    try: return bpy.data.images.load(str(Path(path).resolve()),check_existing=True)
    except Exception as exc: print("IMAGE_WARNING",path,str(exc)); return None
roles={"wood":["Oiled natural oak","Walnut veneer","Dark stained timber"],
       "plaster":["Warm lime plaster"],"concrete":["Warm lime plaster"],
       "metal":["Graphite powder-coated steel"]}
applied=[]
for asset in manifest.get("assets",[]):
    for material_name in roles.get(asset.get("role"),[]):
        mat=bpy.data.materials.get(material_name)
        if not mat or not mat.use_nodes: continue
        nodes,links=mat.node_tree.nodes,mat.node_tree.links; bs=nodes.get("Principled BSDF")
        if not bs: continue
        texcoord=nodes.get("Texture Coordinate") or nodes.new("ShaderNodeTexCoord")
        vector=texcoord.outputs.get("UV")
        if not vector: continue
        maps=asset.get("files",{})
        for key,socket,space in (("diffuse","Base Color","sRGB"),("rough","Roughness","Non-Color")):
            if key not in maps or socket not in bs.inputs: continue
            img=load_image(maps[key]["path"])
            if not img: continue
            img.colorspace_settings.name=space
            node=nodes.new("ShaderNodeTexImage"); node.image=img; node.label="Poly Haven "+asset["id"]+" "+key
            links.new(vector,node.inputs["Vector"]); links.new(node.outputs["Color"],bs.inputs[socket])
        normal_key="nor_gl" if "nor_gl" in maps else None
        if normal_key:
            img=load_image(maps[normal_key]["path"])
            if img:
                img.colorspace_settings.name="Non-Color"
                node=nodes.new("ShaderNodeTexImage"); node.image=img; node.label="Poly Haven "+asset["id"]+" normal"
                nm=nodes.new("ShaderNodeNormalMap")
                links.new(vector,node.inputs["Vector"]); links.new(node.outputs["Color"],nm.inputs["Color"])
                links.new(nm.outputs["Normal"],bs.inputs["Normal"])
        disp_key="disp" if "disp" in maps else None
        if disp_key:
            img=load_image(maps[disp_key]["path"])
            if img:
                img.colorspace_settings.name="Non-Color"
                node=nodes.new("ShaderNodeTexImage"); node.image=img; node.label="Poly Haven "+asset["id"]+" height"
                bump=nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value=.10; bump.inputs["Distance"].default_value=.018
                links.new(vector,node.inputs["Vector"]); links.new(node.outputs["Color"],bump.inputs["Height"])
                links.new(bump.outputs["Normal"],bs.inputs["Normal"])
        applied.append({"asset":asset["id"],"material":material_name})
if manifest.get("hdris"):
    hdr=manifest["hdris"][0]; img=load_image(hdr["path"])
    if img:
        world=bpy.context.scene.world or bpy.data.worlds.new("Poly Haven daylight")
        bpy.context.scene.world=world; world.use_nodes=True
        nt=world.node_tree; bg=nt.nodes.get("Background")
        env=nt.nodes.new("ShaderNodeTexEnvironment"); env.image=img
        coord=nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Generated"],env.inputs["Vector"])
        nt.links.new(env.outputs["Color"],bg.inputs["Color"]); bg.inputs["Strength"].default_value=.35
        print("HDRI_APPLIED",hdr["id"])
# Replace procedural student furniture with real, metre-scale Poly Haven school models.
def import_joined_model(model):
    path=str(Path(model["path"]).resolve()); before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    imported=list(set(bpy.data.objects)-before)
    meshes=[o for o in imported if o.type=="MESH"]
    if not meshes: raise RuntimeError("No mesh objects in "+model["id"])
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active=meshes[0]
    if len(meshes)>1: bpy.ops.object.join()
    obj=bpy.context.view_layer.objects.active
    obj.name="Poly Haven "+model["name"]
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY",center="BOUNDS")
    obj["source"]="Poly Haven CC0"; obj["asset_id"]=model["id"]
    return obj

def linked_copy(source,collection,name,location):
    ob=source.copy(); ob.data=source.data; collection.objects.link(ob)
    ob.name=name; ob.location=location; ob.hide_render=False; ob.hide_viewport=False
    ob["source"]="Poly Haven CC0"; ob["asset_id"]=source.get("asset_id","")
    return ob

model_by_id={m["id"]:m for m in manifest.get("models",[])}
furniture_coll=bpy.data.collections.new("CLASSROOM - imported CC0 furniture")
bpy.context.scene.collection.children.link(furniture_coll)
desk_anchors=[]; chair_anchors=[]
for ob in list(bpy.data.objects):
    if ob.name.startswith("Desk ") and ob.name.endswith(" top"):
        desk_anchors.append((ob.location.x,ob.location.y))
    if ob.name.startswith("Chair ") and ob.name.endswith(" seat"):
        chair_anchors.append((ob.location.x,ob.location.y))
desk_model=None; chair_model=None
for asset_id in ("SchoolDesk_01","SchoolChair_01"):
    model=model_by_id.get(asset_id)
    if not model: continue
    try:
        source=import_joined_model(model)
        # The downloaded Poly Haven models are authored at real-world scale.
        # Keep their source dimensions; place their bounds centre at the desk/chair centre.
        if asset_id=="SchoolDesk_01":
            desk_model=source
            for i,(x,y) in enumerate(desk_anchors):
                linked_copy(source,furniture_coll,f"Student desk asset {i+1}",(x,y,.45))
        elif asset_id=="SchoolChair_01":
            chair_model=source
            for i,(x,y) in enumerate(chair_anchors):
                linked_copy(source,furniture_coll,f"Student chair asset {i+1}",(x,y,.50))
        source.hide_render=True; source.hide_viewport=True
        print("REAL_FURNITURE_PLACED",asset_id)
    except Exception as exc:
        print("MODEL_PLACEMENT_WARNING",asset_id,str(exc))
# Only hide procedural furniture after the corresponding scanned model was successfully placed.
if desk_model:
    for ob in bpy.data.objects:
        if ob.name.startswith("Desk ") and not ob.name.startswith("Desk asset"):
            ob.hide_render=True; ob.hide_viewport=True
if chair_model:
    for ob in bpy.data.objects:
        if ob.name.startswith("Chair "):
            ob.hide_render=True; ob.hide_viewport=True
# Other discovered assets remain inspectable in a hidden staging collection.
other=[m for m in manifest.get("models",[]) if m["id"] not in ("SchoolDesk_01","SchoolChair_01")]
if other:
    coll=bpy.data.collections.new("POLY HAVEN CC0 ASSET LIBRARY - staging")
    bpy.context.scene.collection.children.link(coll)
    for model in other:
        path=str(Path(model["path"]).resolve()); before=set(bpy.data.objects)
        try:
            bpy.ops.import_scene.gltf(filepath=path)
            for ob in set(bpy.data.objects)-before:
                for c in list(ob.users_collection): c.objects.unlink(ob)
                coll.objects.link(ob); ob.hide_render=True; ob.hide_viewport=True
                ob["source"]="Poly Haven CC0"; ob["asset_id"]=model["id"]
        except Exception as exc: print("MODEL_IMPORT_WARNING",model["id"],str(exc))
scene=bpy.context.scene
scene["asset_provider"]="Poly Haven"; scene["asset_license"]="CC0 1.0"
scene["asset_attribution"]="Powered by Poly Haven"
scene["asset_manifest"]="asset-pack/manifest.json"
scene["pbr_material_assignments"]=json.dumps(applied)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
out=os.path.join(os.path.dirname(blend_path),"environment.glb")
bpy.ops.export_scene.gltf(filepath=out,export_format="GLB",export_apply=True,export_image_format="AUTO")
scene.render.filepath=os.path.join(os.path.dirname(blend_path),"preview.png")
bpy.ops.render.render(write_still=True)
print("PBR_POSTPROCESS_COMPLETE",len(applied))
