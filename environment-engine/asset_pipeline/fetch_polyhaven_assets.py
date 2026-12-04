#!/usr/bin/env python3
"""Fetch a reproducible CC0 asset pack from Poly Haven for OsteoRig."""
import hashlib, json, os, re, sys, urllib.request
from pathlib import Path
API="https://api.polyhaven.com"
UA="OsteoRig-Classroom-AssetPipeline/1.0 (https://github.com/Nerochaze101/OSTEORIG)"
ROOT=Path(sys.argv[1] if len(sys.argv)>1 else "asset-pack")
ROOT.mkdir(parents=True,exist_ok=True)
def get_json(url):
    req=urllib.request.Request(url,headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=45) as r: return json.loads(r.read().decode("utf-8"))
def download(url,path):
    req=urllib.request.Request(url,headers={"User-Agent":UA}); h=hashlib.sha256()
    path.parent.mkdir(parents=True,exist_ok=True)
    with urllib.request.urlopen(req,timeout=90) as r,path.open("wb") as f:
        while True:
            b=r.read(1024*1024)
            if not b: break
            h.update(b); f.write(b)
    return h.hexdigest()
def walk_files(node,trail=()):
    if isinstance(node,dict):
        if isinstance(node.get("url"),str): yield trail,node
        for k,v in node.items(): yield from walk_files(v,trail+(str(k),))
    elif isinstance(node,list):
        for i,v in enumerate(node): yield from walk_files(v,trail+(str(i),))
def main():
    catalog=get_json(API+"/assets?type=textures")
    roles={"wood":("wood","floor","plank","oak"),"plaster":("plaster","stucco","wall"),
           "concrete":("concrete","cement"),"metal":("metal","steel","painted")}
    manifest={"provider":"Poly Haven","license":"CC0 1.0","api":API,"assets":[],"models":[],"hdris":[],"notes":[]}
    used=set()
    for role,words in roles.items():
        choices=[]
        for aid,m in catalog.items():
            s=" ".join([aid,m.get("name",""),m.get("description",""),m.get("category","")]+m.get("tags",[])).lower()
            if any(w in s for w in words) and aid not in used: choices.append((int(m.get("download_count",0)),aid,m))
        if not choices:
            manifest["notes"].append("No texture candidate for "+role); continue
        _,aid,meta=max(choices); used.add(aid); tree=get_json(API+"/files/"+aid)
        found=list(walk_files(tree)); selected={}
        for channel,needles in {"diffuse":("diffuse","albedo","color"),"rough":("rough",),
                                "nor_gl":("nor_gl","normal"),"disp":("disp","height")}.items():
            matches=[(p,v) for p,v in found if any(n in " ".join(p).lower() for n in needles)
                     and any(x in " ".join(p).lower() for x in ("2k","2048"))]
            if not matches:
                matches=[(p,v) for p,v in found if any(n in " ".join(p).lower() for n in needles)]
            if matches:
                p,info=matches[0]; ext=os.path.splitext(info["url"].split("?")[0])[1] or ".bin"
                dest=ROOT/"textures"/aid/(channel+ext); digest=download(info["url"],dest)
                selected[channel]={"path":dest.as_posix(),"url":info["url"],"sha256":digest,"size":dest.stat().st_size}
        manifest["assets"].append({"id":aid,"name":meta.get("name",aid),"role":role,
                                   "category":meta.get("category"),"files":selected})
    hdris=get_json(API+"/assets?type=hdris"); picks=[]
    for aid,m in hdris.items():
        s=" ".join([aid,m.get("name",""),m.get("description",""),m.get("category","")]+m.get("tags",[])).lower()
        if any(w in s for w in ("daylight","overcast","sunny","outdoor","courtyard")):
            picks.append((int(m.get("download_count",0)),aid,m))
    if picks:
        _,aid,meta=max(picks); found=list(walk_files(get_json(API+"/files/"+aid)))
        matches=[(p,v) for p,v in found if p and str(p[-1]).lower()=="hdr"]
        matches.sort(key=lambda x:0 if "2k" in " ".join(x[0]).lower() else 1 if "1k" in " ".join(x[0]).lower() else 9)
        if matches:
            _,info=matches[0]; dest=ROOT/"hdri"/(aid+".hdr"); digest=download(info["url"],dest)
            manifest["hdris"].append({"id":aid,"name":meta.get("name",aid),"path":dest.as_posix(),
                                      "url":info["url"],"sha256":digest,"size":dest.stat().st_size})
    else: manifest["notes"].append("No daylight HDRI candidate found")
    models=get_json(API+"/assets?type=models")
    # Prefer actual classroom assets, not generic furniture.
    preferred=["SchoolDesk_01","SchoolChair_01"]
    ordered=[(aid,models[aid]) for aid in preferred if aid in models]
    candidates=[]
    keys=("chair","desk","table","book","bookshelf","school","lamp")
    for aid,m in models.items():
        if aid in preferred: continue
        s=" ".join([aid,m.get("name",""),m.get("description",""),m.get("category","")]+m.get("tags",[])).lower()
        hits=[k for k in keys if k in s]
        if hits: candidates.append((len(hits),int(m.get("download_count",0)),aid,m))
    ordered += [(aid,m) for _,_,aid,m in sorted(candidates,reverse=True)[:3]]
    for aid,meta in ordered:
        found=list(walk_files(get_json(API+"/files/"+aid)))
        glb=[(p,v) for p,v in found if p and "glb" in " ".join(p).lower()]
        gltf=[(p,v) for p,v in found if p and "gltf" in " ".join(p).lower()]
        if glb:
            trail,info=glb[0]; dest=ROOT/"models"/aid/(aid+".glb")
            digest=download(info["url"],dest)
            manifest["models"].append({"id":aid,"name":meta.get("name",aid),"path":dest.as_posix(),
                "format":"glb","url":info["url"],"sha256":digest,"size":dest.stat().st_size})
        elif gltf:
            trail,info=gltf[0]; root=trail[0]; model_root=ROOT/"models"/aid; downloaded=[]
            # Preserve the full glTF folder layout, including .bin and texture dependencies.
            for subtrail,subinfo in found:
                if subtrail and subtrail[0]==root:
                    relative=Path(*subtrail[1:])
                    if not relative.parts: continue
                    # The Poly Haven tree can include URL-bearing directory records.
                    # Only download actual file records with a recognised file extension.
                    # Validate the path's filename, not just the URL: Poly Haven's
                    # tree can expose URL-bearing directory nodes (for example
                    # "include") whose URL happens to end in a file-like suffix.
                    ext_check=relative.suffix.lower()
                    if ext_check not in (".gltf",".bin",".png",".jpg",".jpeg",".webp",".tga",".exr",".hdr",".ktx2"):
                        continue
                    dest=model_root/relative
                    # A prior malformed record must never turn a required folder
                    # into a file. Skip the conflicting record and preserve the
                    # rest of the model; the manifest makes missing dependencies visible.
                    if any(parent.exists() and not parent.is_dir() for parent in dest.parents):
                        print("SKIP_PATH_CONFLICT", dest.as_posix())
                        continue
                    if dest.exists() and dest.is_dir(): continue
                    digest=download(subinfo["url"],dest)
                    downloaded.append({"path":dest.as_posix(),"url":subinfo["url"],
                        "sha256":digest,"size":dest.stat().st_size})
            gltf_path=model_root/Path(*trail[1:])
            manifest["models"].append({"id":aid,"name":meta.get("name",aid),"path":gltf_path.as_posix(),
                "format":"gltf","url":info["url"],"files":downloaded})
    (ROOT/"manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    print(json.dumps({"texture_assets":len(manifest["assets"]),"models":len(manifest["models"]),
                      "hdris":len(manifest["hdris"]),"notes":manifest["notes"]},indent=2))
    if not manifest["assets"]: raise SystemExit("No PBR texture assets downloaded; refusing asset-backed render.")
if __name__=="__main__": main()
