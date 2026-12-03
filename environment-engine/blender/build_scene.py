"""OsteoRig classroom visual-quality builder (Blender 4.2+)."""
import argparse, json, math, os, sys
import bpy
from mathutils import Vector

def cli():
    a = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True); p.add_argument("--output-dir", required=True)
    return p.parse_args(a)

def mat(name, color, rough=.7, metal=0, texture=None):
    c=tuple(int(color.lstrip("#")[i:i+2],16)/255 for i in (0,2,4))+(1,)
    m=bpy.data.materials.new(name); m.diffuse_color=c; m.use_nodes=True
    n=m.node_tree.nodes; l=m.node_tree.links; b=n.get("Principled BSDF")
    b.inputs["Base Color"].default_value=c; b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal
    if texture:
        t=n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=texture; t.inputs["Detail"].default_value=3
        tc=n.new("ShaderNodeTexCoord"); l.new(tc.outputs["Generated"],t.inputs["Vector"])
        bump=n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value=.10; bump.inputs["Distance"].default_value=.025
        l.new(t.outputs["Fac"],bump.inputs["Height"]); l.new(bump.outputs["Normal"],b.inputs["Normal"])
        r=n.new("ShaderNodeMapRange"); r.inputs["To Min"].default_value=max(.25,rough-.08); r.inputs["To Max"].default_value=min(.98,rough+.12)
        l.new(t.outputs["Fac"],r.inputs["Value"]); l.new(r.outputs["Result"],b.inputs["Roughness"])
    return m

def box(name, loc, size, material, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o=bpy.context.object; o.name=name; o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if material:o.data.materials.append(material)
    if bevel:
        q=o.modifiers.new("Rounded manufactured edges","BEVEL"); q.width=bevel; q.segments=3
        o.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
    return o

def aim(o, target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()

def build(s,out):
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    d=s["dimensions"]; lay=s["layout"]; st=s["style"]; rs=s["render"]
    w,dep,h=d["width_m"],d["depth_m"],d["height_m"]; hw,hd=w/2,dep/2
    plaster=mat("Warm textured plaster",st["wall_color"],.9,texture=22)
    oak=mat("Natural oak floor",st["floor_color"],.42,texture=5)
    walnut=mat("Walnut desk wood",st["desk_color"],.36,texture=5)
    dark=mat("Dark stained timber","#49372A",.48,texture=7)
    chalk=mat("Deep green chalkboard",st["board_color"],.92,texture=35)
    ivory=mat("Warm ivory trim","#F2EBDD",.42)
    steel=mat("Graphite powder-coated steel","#343B40",.34,.45)
    glass=mat("Window glass","#A8D4E5",.16,.05)
    red=mat("Terracotta workbook","#A84D3C",.55); paper=mat("Workbook paper","#F1E8D3",.86)
    box("Floor",(0,0,-.12),(w,dep,.24),oak,.035)
    seam=mat("Floor seams","#604832",.8)
    for i in range(1,22): box("Oak plank joint",(0,-hd+i*dep/22,.006),(w-.08,.007,.004),seam)
    box("Back wall",(0,hd,h/2),(w,.18,h),plaster,.02)
    # Real openings in the left wall; no solid wall behind the glass.
    centers=[-dep*.34+i*(dep*.68)/2 for i in range(3)]; ww,wh,wz=1.45,1.45,2.15; cur=-hd
    for c in centers:
        lo,hi=c-ww/2,c+ww/2
        if lo>cur: box("Left wall pier",(-hw,(cur+lo)/2,h/2),(.18,lo-cur,h),plaster,.012)
        box("Wall below window",(-hw,c,(wz-wh/2)/2),(.18,ww,wz-wh/2),plaster)
        top=h-wz-wh/2; box("Wall above window",(-hw,c,wz+wh/2+top/2),(.18,ww,top),plaster)
        cur=hi
    if cur<hd: box("Left wall end",(-hw,(cur+hd)/2,h/2),(.18,hd-cur,h),plaster,.012)
    box("Right wall",(hw,0,h/2),(.18,dep,h),plaster,.02)
    for x in (-1,1):box("Wall skirting",(x*(hw-.105),0,.09),(.055,dep-.1,.18),ivory,.01)
    box("Rear skirting",(0,hd-.105,.09),(w-.1,.055,.18),ivory,.01)
    box("Ceiling edge",(0,0,h),(w,dep,.1),ivory,.02)
    # Board with actual lettering.
    bw,bh=min(4.4,w*.55),1.25; bz=1.95
    box("Chalkboard timber frame",(0,hd-.13,bz),(bw+.18,.13,bh+.16),dark,.035)
    box("Chalkboard surface",(0,hd-.055,bz),(bw,.035,bh),chalk,.012)
    box("Chalk tray",(0,hd-.02,bz-bh/2-.1),(bw+.12,.16,.08),walnut,.015)
    white=mat("Chalk dust","#F4F0DF",.95)
    for txt,z,size in [("WELCOME TO CLASS",bz+.23,.22),("READ  •  THINK  •  CREATE",bz-.18,.12)]:
        f=bpy.data.curves.new("Chalk writing","FONT"); f.body=txt; f.size=size; f.extrude=.001
        o=bpy.data.objects.new("Chalk writing",f); bpy.context.collection.objects.link(o)
        o.location=(-bw*.36,hd-.032,z); o.rotation_euler=(math.radians(90),0,0); f.materials.append(white)
    # Windows, frames, sills and outdoor sky/greenery visible through openings.
    sky=mat("Exterior sky","#9FC7D8",.95); green=mat("Exterior greenery","#567B55",.95)
    for i,c in enumerate(centers):
        box("Window glass",(-hw+.10,c,wz),(.035,ww,wh),glass,.01)
        for yy in (c-.76,c+.76):box("Window vertical frame",(-hw+.065,yy,wz),(.12,.07,1.58),ivory,.01)
        for zz in (wz-.76,wz+.76):box("Window horizontal frame",(-hw+.065,c,zz),(.12,1.58,.07),ivory,.01)
        box("Window mullion",(-hw+.045,c,wz),(.13,.045,1.42),ivory,.008)
        box("Window sill",(-hw+.02,c,wz-wh/2-.035),(.28,1.58,.09),ivory,.015)
        box("Outdoor sky card",(-hw-.34,c,wz+.2),(.025,1.34,.98),sky)
        box("Outdoor landscape card",(-hw-.32,c,wz-.48),(.03,1.34,.34),green)
    # Student desks, chairs, books and pencils.
    rows,cols=lay["rows"],lay["columns"]; count=lay.get("desk_count") or rows*cols
    sx,sy=lay["desk_spacing_x_m"],lay["desk_spacing_y_m"]; start=-((cols-1)*sx)/2
    pencilmat=mat("Yellow pencil","#D6A33D",.48)
    for r in range(rows):
        for c in range(cols):
            k=r*cols+c
            if k>=count: break
            x,y=start+c*sx,-.3+r*sy
            box(f"Desk {k+1} top",(x,y,.78),(1.18,.68,.09),walnut,.035)
            for dx in (-.49,.49):
                for dy in (-.25,.25):box(f"Desk {k+1} leg",(x+dx,y+dy,.39),(.055,.055,.74),steel,.012)
            box("Desk front apron",(x,y-.29,.68),(.96,.045,.15),dark,.01)
            cy=y+.57
            box(f"Chair {k+1} seat",(x,cy,.47),(.48,.46,.08),dark,.025)
            box(f"Chair {k+1} back",(x,cy+.2,.82),(.48,.075,.68),dark,.025)
            for dx in (-.19,.19):
                for dy in (-.17,.17):box("Chair leg",(x+dx,cy+dy,.23),(.045,.045,.46),steel,.01)
            box("Workbook cover",(x-.17,y-.03,.855),(.34,.25,.035),red,.012)
            box("Workbook pages",(x-.17,y-.03,.876),(.31,.22,.008),paper,.003)
            p=box("Pencil",(x+.24,y-.18,.885),(.30,.018,.018),pencilmat,.008); p.rotation_euler[2]=math.radians(12)
    # Teacher station.
    ty=-hd+1; tx=w*.22
    box("Teacher desk top",(tx,ty,.82),(1.65,.78,.12),walnut,.045)
    for dx in (-.68,.68):
        for dy in (-.27,.27):box("Teacher desk leg",(tx+dx,ty+dy,.4),(.07,.07,.78),steel,.012)
    # Ceiling panels and window-side softbox daylight.
    for x in (-w*.25,w*.25):
        for y in (-dep*.18,dep*.28):
            box("Ceiling light diffuser",(x,y,h-.12),(1.25,.34,.08),ivory,.03)
            ld=bpy.data.lights.new("Soft ceiling panel","AREA"); ld.energy=260; ld.shape="RECTANGLE"; ld.size=1.2; ld.size_y=.35
            lo=bpy.data.objects.new("Soft ceiling panel",ld); bpy.context.collection.objects.link(lo); lo.location=(x,y,h-.22)
    world=bpy.data.worlds.new("Classroom ambient") if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world=world; world.use_nodes=True
    world.node_tree.nodes["Background"].inputs["Color"].default_value=(.22,.29,.38,1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value=.22
    ld=bpy.data.lights.new("Window daylight","AREA"); ld.energy=850; ld.shape="DISK"; ld.size=5
    lo=bpy.data.objects.new("Window daylight",ld); bpy.context.collection.objects.link(lo)
    lo.location=(-hw+.5,-1,h-.4); lo.rotation_euler=(math.radians(18),0,math.radians(-25))
    camd=bpy.data.cameras.new("Classroom camera"); cam=bpy.data.objects.new("Classroom camera",camd)
    bpy.context.collection.objects.link(cam); cam.location=(w*.38,-dep*.98,h*.78); aim(cam,(0,.75,1.35))
    camd.lens=34; camd.dof.use_dof=True; camd.dof.focus_distance=(Vector((0,.8,1.1))-cam.location).length; camd.dof.aperture_fstop=8
    scene=bpy.context.scene; scene.camera=cam; scene.render.engine=rs["engine"]
    scene.render.resolution_x=rs["resolution_x"]; scene.render.resolution_y=rs["resolution_y"]; scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"; scene.render.film_transparent=False
    scene.view_settings.view_transform="AgX"; scene.view_settings.look="AgX - Medium High Contrast"; scene.view_settings.exposure=-.35
    if scene.render.engine=="CYCLES": scene.cycles.samples=rs["samples"]; scene.cycles.use_denoising=True
    else: scene.eevee.taa_render_samples=rs["samples"]
    os.makedirs(out,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,"environment.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,"environment.glb"),export_format="GLB",export_apply=True,export_yup=True)
    scene.render.filepath=os.path.join(out,"preview.png"); bpy.ops.render.render(write_still=True)
    print("OSTEORIG_ENVIRONMENT_BUILD_COMPLETE")

if __name__=="__main__":
    a=cli()
    with open(a.input,encoding="utf-8") as f: spec=json.load(f)
    build(spec,os.path.abspath(a.output_dir))
