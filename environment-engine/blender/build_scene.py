"""OsteoRig classroom prototype builder (Blender 4.2+); real-asset replacement and PBR processing run in asset_pipeline."""
import argparse, json, math, os, sys
import bpy
from mathutils import Vector

def cli():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--output-dir", required=True)
    return p.parse_args(args)

def mat(name, color, rough=.6, metal=0, texture=None, bump=.12):
    c = tuple(int(color.lstrip("#")[i:i+2], 16)/255 for i in (0,2,4)) + (1,)
    m = bpy.data.materials.new(name); m.diffuse_color=c; m.use_nodes=True
    n=m.node_tree.nodes; links=m.node_tree.links; bs=n.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=c
    bs.inputs["Roughness"].default_value=rough
    bs.inputs["Metallic"].default_value=metal
    if texture:
        tex=n.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value=texture
        tex.inputs["Detail"].default_value=4; tex.inputs["Roughness"].default_value=.72
        coord=n.new("ShaderNodeTexCoord")
        mapping=n.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value=(1.0, 3.5, 1.0)
        links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        ramp=n.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position=.22
        ramp.color_ramp.elements[0].color=tuple(v*.72 for v in c[:3])+(1,)
        ramp.color_ramp.elements[1].position=.78
        ramp.color_ramp.elements[1].color=tuple(min(1,v*1.16) for v in c[:3])+(1,)
        links.new(tex.outputs["Fac"],ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"],bs.inputs["Base Color"])
        b=n.new("ShaderNodeBump"); b.inputs["Strength"].default_value=bump
        b.inputs["Distance"].default_value=.018
        links.new(tex.outputs["Fac"],b.inputs["Height"]); links.new(b.outputs["Normal"],bs.inputs["Normal"])
    return m

def box(name, loc, size, material, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.name=name; o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if material: o.data.materials.append(material)
    if bevel:
        b=o.modifiers.new("Soft manufactured edges","BEVEL"); b.width=bevel; b.segments=4
        o.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
    return o

def tube(name, points, radius, material):
    cu=bpy.data.curves.new(name,"CURVE"); cu.dimensions="3D"; cu.resolution_u=12
    cu.bevel_depth=radius; cu.bevel_resolution=4
    sp=cu.splines.new("BEZIER"); sp.bezier_points.add(len(points)-1)
    for p,co in zip(sp.bezier_points,points):
        p.co=co; p.handle_left_type="AUTO"; p.handle_right_type="AUTO"
    ob=bpy.data.objects.new(name,cu); bpy.context.collection.objects.link(ob)
    cu.materials.append(material); return ob

def aim(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()

def tree(name, x, y, scale, trunk, foliage):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.10*scale, depth=1.5*scale, location=(x,y,.75*scale))
    t=bpy.context.object; t.name=name+" trunk"; t.data.materials.append(trunk)
    for z,r in ((1.25,.62),(1.75,.48),(2.15,.34)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=r*scale,location=(x,y,z*scale))
        o=bpy.context.object; o.name=name+" foliage"; o.scale=(1,.82,1.05); o.data.materials.append(foliage)
    return t

def build(s,out):
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    d=s["dimensions"]; lay=s["layout"]; st=s["style"]; rs=s["render"]
    w,dep,h=d["width_m"],d["depth_m"],d["height_m"]; hw,hd=w/2,dep/2
    plaster=mat("Warm lime plaster","#C9BDAA",.92,texture=24,bump=.10)
    oak=mat("Oiled natural oak","#96683F",.42,texture=5,bump=.16)
    walnut=mat("Walnut veneer","#5D3927",.36,texture=4,bump=.12)
    dark=mat("Dark stained timber","#34251D",.46,texture=7)
    chalk=mat("Matte forest-green chalkboard","#0D352A",.96)
    ivory=mat("Warm ivory enamel","#F2EBDD",.32)
    steel=mat("Graphite powder-coated steel","#252D32",.34,.55,texture=14)
    glass=mat("Blue-grey architectural glass","#A8D4E5",.18,0)
    # The classroom render uses Cycles: mix a small amount of tinted glass with
    # a transparent surface so the exterior geometry remains clearly visible.
    gn=glass.node_tree.nodes; gl=glass.node_tree.links
    glass_bsdf=gn.get("Principled BSDF")
    glass_bsdf.inputs["Base Color"].default_value=(0.48,0.68,0.74,1)
    transparent=gn.new("ShaderNodeBsdfTransparent")
    glass_mix=gn.new("ShaderNodeMixShader")
    glass_mix.inputs[0].default_value=0.0
    gl.new(transparent.outputs["BSDF"],glass_mix.inputs[1])
    gl.new(glass_bsdf.outputs["BSDF"],glass_mix.inputs[2])
    gl.new(glass_mix.outputs["Shader"],gn.get("Material Output").inputs["Surface"])
    red=mat("Terracotta workbook","#A84D3C",.5,texture=24)
    paper=mat("Cream paper","#F1E8D3",.82,texture=65)
    seam=mat("Oak joint shadow","#604832",.8)
    box("Floor",(0,0,-.12),(w,dep,.24),oak,.025)
    # Individual board seams and narrow end joints create a believable plank floor.
    for i in range(1,25):
        y=-hd+i*dep/25
        box("Oak plank seam",(0,y,.006),(w-.04,.006,.003),seam)
    for y in (-hd+.45,0,hd-.45):
        for x in (-w*.32,0,w*.32):
            box("Plank end joint",(x,y,.008),(.006,.42,.003),seam)
    box("Rear wall",(0,hd,h/2),(w,.18,h),plaster,.018)
    # Window openings are built from separate wall sections rather than a solid wall.
    centers=[-dep*.34+i*(dep*.68)/2 for i in range(3)]
    ww,wh,wz=1.45,1.45,2.15; cur=-hd
    for c in centers:
        lo,hi=c-ww/2,c+ww/2
        if lo>cur: box("Left wall pier",(-hw,(cur+lo)/2,h/2),(.18,lo-cur,h),plaster,.012)
        box("Wall below window",(-hw,c,(wz-wh/2)/2),(.18,ww,wz-wh/2),plaster)
        top=h-wz-wh/2
        box("Wall above window",(-hw,c,wz+wh/2+top/2),(.18,ww,top),plaster)
        cur=hi
    if cur<hd: box("Left wall end",(-hw,(cur+hd)/2,h/2),(.18,hd-cur,h),plaster,.012)
    box("Right wall",(hw,0,h/2),(.18,dep,h),plaster,.018)
    for x in (-1,1): box("Wall skirting",(x*(hw-.105),0,.09),(.055,dep-.1,.18),ivory,.012)
    box("Rear skirting",(0,hd-.105,.09),(w-.1,.055,.18),ivory,.012)
    box("Ceiling edge",(0,0,h),(w,dep,.1),ivory,.018)
    # Chalkboard with a layered frame, chalk rail and subtle writing.
    bw,bh=min(4.4,w*.55),1.25; bz=1.95
    box("Chalkboard timber surround",(0,hd-.10,bz),(bw+.2,.14,bh+.2),dark,.04)
    box("Chalkboard enamel surface",(0,hd-.18,bz),(bw,.035,bh),chalk,.012)
    box("Chalk tray",(0,hd-.22,bz-bh/2-.11),(bw+.12,.17,.075),walnut,.012)
    white=mat("Chalk pigment","#F4F0DF",.95)
    for txt,z,size in [("WELCOME TO CLASS",bz+.23,.28),("READ  •  THINK  •  CREATE",bz-.18,.16)]:
        f=bpy.data.curves.new("Chalk lettering","FONT"); f.body=txt; f.size=size; f.extrude=.0008
        o=bpy.data.objects.new("Chalk lettering",f); bpy.context.collection.objects.link(o)
        o.location=(-bw*.36,hd-.205,z); o.rotation_euler=(math.radians(90),0,0); f.materials.append(white)
    # Exterior panorama: continuous bright sky, layered green landscape and distant campus buildings.
    sky=mat("Exterior sky","#9FC7D8",.96)
    sky_bs=sky.node_tree.nodes.get("Principled BSDF")
    sky_bs.inputs["Emission Color"].default_value=(.34,.62,.82,1)
    sky_bs.inputs["Emission Strength"].default_value=1.15
    grass=mat("Exterior lawn","#668B50",.98,texture=8,bump=.08)
    foliage=mat("Tree leaves","#477B3E",.94,texture=12,bump=.06)
    trunk=mat("Tree bark","#65452F",.9,texture=18)
    building=mat("Distant warm campus buildings","#C7B79A",.92,texture=18,bump=.04)
    distant=mat("Distant blue-green landscape","#789A8A",.98,texture=6,bump=.03)
    outside_x=-hw-3.8
    # A single continuous luminous backdrop prevents dark gaps between window views.
    box("Continuous outdoor sky panorama",(outside_x,0,h*.72),(.06,dep+18,h+8),sky)
    # Horizon layers sit between the glazing and backdrop, with visible depth separation.
    box("Far landscape ridge",(-hw-3.05,0,.48),(.12,dep+14,.95),distant,.08)
    box("Exterior lawn foreground",(-hw-2.55,0,.06),(.12,dep+14,.12),grass,.025)
    # Low campus buildings across the full window span.
    for yy,wwidth,bheight in [(-5.0,2.5,1.8),(-1.7,2.0,1.35),(2.2,2.8,1.65),(5.0,2.0,1.25)]:
        box("Campus building exterior",(-hw-3.15,yy,bheight/2),(0.22,wwidth,bheight),building,.035)
        for wy in (-.55,-.15,.25,.55):
            if abs(wy)<wwidth/2-.12:
                for wz2 in (.55,1.0,1.4):
                    if wz2 < bheight-.15:
                        win=mat("Exterior building window glass","#9FC6D5",.28)
                        box("Campus building window",(-hw-3.025,yy+wy,wz2),(.012,.12,.16),win,.004)
    # Tree canopies are staggered across the vista so each opening reveals foliage and sky.
    for yy,scale in [(-5.6,.85),(-4.2,1.05),(-2.8,.72),(-.8,.9),(1.0,1.08),(2.9,.82),(4.5,1.0),(5.8,.76)]:
        tree("Exterior landscape tree",-hw-2.45,yy,scale,trunk,foliage)
    # Remove glazing geometry: clear architectural openings give the camera an unobstructed vista.
    for i,c in enumerate(centers):
        for yy in (c-.73,c+.73):
            box("Window jamb",(-hw+.055,yy,wz),(.11,.075,1.55),ivory,.018)
        for zz in (wz-.73,wz+.73):
            box("Window rail",(-hw+.055,c,zz),(.11,1.55,.075),ivory,.018)
        box("Window vertical mullion",(-hw+.04,c,wz),(.12,.045,1.38),ivory,.012)
        box("Window sill",(-hw+.015,c,wz-wh/2-.035),(.28,1.58,.09),ivory,.018)
        # Inner timber reveal adds wall thickness and a finished architectural edge.
        for yy in (c-.68,c+.68):
            box("Inner timber window reveal",(-hw+.115,yy,wz),(.045,.045,1.40),walnut,.01)
    # Student desks: rounded timber tops, apron rails, metal legs and realistic chair structure.
    rows,cols=lay["rows"],lay["columns"]; count=lay.get("desk_count") or rows*cols
    sx,sy=lay["desk_spacing_x_m"],lay["desk_spacing_y_m"]; start=-((cols-1)*sx)/2
    pencilmat=mat("Yellow lacquer pencil","#D6A33D",.42)
    for r in range(rows):
        for c in range(cols):
            k=r*cols+c
            if k>=count: break
            x,y=start+c*sx,-.3+r*sy
            box(f"Desk {k+1} top",(x,y,.78),(1.18,.68,.085),walnut,.065)
            box("Desk top inset panel",(x,y,.826),(1.02,.52,.008),oak,.018)
            # Slim edge band and four powder-coated legs.
            box("Desk front edge band",(x,y-.333,.775),(1.12,.018,.035),dark,.008)
            for dx in (-.49,.49):
                for dy in (-.25,.25):
                    box(f"Desk {k+1} leg",(x+dx,y+dy,.39),(.052,.052,.74),steel,.018)
            for z in (.34,.64):
                box("Desk side stretcher",(x,y,z),(.96,.035,.035),steel,.01)
            box("Desk front apron",(x,y-.29,.68),(.96,.045,.15),dark,.018)
            box("Desk side apron left",(x-.49,y,.68),(.045,.48,.14),dark,.014)
            box("Desk side apron right",(x+.49,y,.68),(.045,.48,.14),dark,.014)
            box("Under-desk book shelf",(x,y+.08,.57),(.82,.38,.035),walnut,.018)
            cy=y+.57
            box(f"Chair {k+1} seat",(x,cy,.47),(.49,.46,.085),dark,.035)
            # Open slatted back with rounded upper rail instead of a solid slab.
            for dx in (-.205,.205):
                box("Chair back upright",(x+dx,cy+.20,.82),(.045,.055,.69),dark,.018)
            box("Chair lower back rail",(x,cy+.20,.63),(.45,.06,.09),dark,.018)
            box("Chair upper back rail",(x,cy+.20,1.12),(.48,.07,.12),dark,.045)
            tube("Curved chair back cap",[(x-.23,cy+.19,1.14),(x-.12,cy+.13,1.19),(x,cy+.12,1.20),(x+.12,cy+.13,1.19),(x+.23,cy+.19,1.14)],.022,walnut)
            box("Chair lower footrest",(x,cy,.30),(.42,.035,.035),steel,.012)
            box("Chair back centre slat",(x,cy+.205,.87),(.055,.045,.36),walnut,.015)
            for dx in (-.19,.19):
                for dy in (-.17,.17):
                    box("Chair leg",(x+dx,cy+dy,.23),(.042,.042,.46),steel,.012)
            box("Workbook cover",(x-.17,y-.03,.835),(.34,.25,.025),red,.01)
            box("Workbook page block",(x-.17,y-.03,.851),(.31,.22,.008),paper,.003)
            for j in range(3):
                box("Workbook page line",(x-.17,y-.03+j*.045,.856),(.24,.002,.001),seam)
            p=box("Pencil",(x+.24,y-.18,.872),(.30,.018,.018),pencilmat,.008)
            p.rotation_euler[2]=math.radians(12)
    # Teacher station with drawer fronts and a modest chair.
    ty=-hd+1; tx=w*.22
    box("Teacher desk top",(tx,ty,.82),(1.65,.78,.12),walnut,.05)
    box("Teacher desk modesty panel",(tx,ty+.25,.48),(1.35,.045,.48),dark,.018)
    for dx in (-.68,.68):
        for dy in (-.27,.27): box("Teacher desk leg",(tx+dx,ty+dy,.4),(.07,.07,.78),steel,.015)
    for z in (.62,.72):
        box("Teacher drawer front",(tx-.45,ty-.405,z),(.48,.025,.07),walnut,.012)
        box("Drawer pull",(tx-.45,ty-.426,z),(.09,.018,.012),steel,.005)
    # Soft, layered lighting: daylight sun plus large window and ceiling sources.
    for x in (-w*.25,w*.25):
        for y in (-dep*.18,dep*.28):
            box("Ceiling light diffuser",(x,y,h-.12),(1.25,.34,.07),ivory,.035)
            ld=bpy.data.lights.new("Ceiling softbox","AREA"); ld.energy=55; ld.shape="RECTANGLE"; ld.size=1.25; ld.size_y=.38
            lo=bpy.data.objects.new("Ceiling softbox",ld); bpy.context.collection.objects.link(lo); lo.location=(x,y,h-.22)
    world=bpy.data.worlds.new("Classroom ambient") if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world=world; world.use_nodes=True
    world.node_tree.nodes["Background"].inputs["Color"].default_value=(.30,.38,.48,1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value=.20
    ld=bpy.data.lights.new("Window daylight","AREA"); ld.energy=280; ld.shape="DISK"; ld.size=4
    lo=bpy.data.objects.new("Window daylight",ld); bpy.context.collection.objects.link(lo)
    lo.location=(-hw+1.0,-.5,h-.35); aim(lo,(0,1.2,1.2))
    sun_data=bpy.data.lights.new("Natural daylight sun","SUN"); sun_data.energy=.72; sun_data.angle=math.radians(22)
    sun=bpy.data.objects.new("Natural daylight sun",sun_data); bpy.context.collection.objects.link(sun)
    sun.rotation_euler=(math.radians(24),math.radians(-18),math.radians(-28))
    camd=bpy.data.cameras.new("Classroom camera"); cam=bpy.data.objects.new("Classroom camera",camd)
    bpy.context.collection.objects.link(cam); cam.location=(w*.38,-dep*.98,h*.78); aim(cam,(0,.75,1.35))
    camd.lens=36; camd.dof.use_dof=True
    camd.dof.focus_distance=(Vector((0,.8,1.1))-cam.location).length; camd.dof.aperture_fstop=11
    scene=bpy.context.scene; scene.camera=cam; scene.render.engine=rs["engine"]
    scene.render.resolution_x=rs["resolution_x"]; scene.render.resolution_y=rs["resolution_y"]; scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"; scene.render.film_transparent=False
    scene.view_settings.view_transform="AgX"; scene.view_settings.look="AgX - Medium High Contrast"; scene.view_settings.exposure=-.55
    if scene.render.engine=="CYCLES":
        scene.cycles.samples=rs["samples"]; scene.cycles.use_denoising=True
    else:
        scene.eevee.taa_render_samples=rs["samples"]
    os.makedirs(out,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,"environment.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,"environment.glb"),export_format="GLB",export_apply=True,export_yup=True)
    scene.render.filepath=os.path.join(out,"preview.png"); bpy.ops.render.render(write_still=True)
    print("OSTEORIG_ENVIRONMENT_BUILD_COMPLETE")

if __name__=="__main__":
    a=cli()
    with open(a.input,encoding="utf-8") as f: spec=json.load(f)
    build(spec,os.path.abspath(a.output_dir))
