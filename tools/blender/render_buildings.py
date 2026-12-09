"""Prototype: render WGS84 GeoJSON Polygon/MultiPolygon building footprints as a stylized isometric PNG.
Usage: blender -b --python tools/blender/render_buildings.py -- --input buildings.geojson --output preview.png
Requires Blender's bundled bpy; no paid APIs. Preview only, not production tile alignment.
"""
import bpy, json, math, sys, argparse
from pathlib import Path
from mathutils import Vector

argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
p = argparse.ArgumentParser()
p.add_argument("--input", required=True)
p.add_argument("--output", required=True)
args = p.parse_args(argv)
data = json.loads(Path(args.input).read_text())
features = data.get("features", [])
polys = []
for f in features:
    geom = f.get("geometry") or {}
    typ = geom.get("type")
    coords = geom.get("coordinates") or []
    groups = [coords] if typ == "Polygon" else coords if typ == "MultiPolygon" else []
    for rings in groups:
        if rings and len(rings[0]) >= 4:
            polys.append((rings[0], f.get("properties") or {}))
if not polys:
    raise SystemExit("No building polygons found")
allpts = [pt for ring, _ in polys for pt in ring]
lon0 = sum(pt[0] for pt in allpts)/len(allpts)
lat0 = sum(pt[1] for pt in allpts)/len(allpts)
mx = 111320 * math.cos(math.radians(lat0))
my = 110574

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
colors = [(0.75,0.48,0.36,1),(0.40,0.64,0.72,1),(0.84,0.71,0.45,1),(0.61,0.59,0.77,1),(0.72,0.76,0.67,1)]
materials=[]
for i,c in enumerate(colors):
    m=bpy.data.materials.new("Bako facade %d"%i)
    m.diffuse_color=c
    materials.append(m)
bounds=[]
for idx,(ring,props) in enumerate(polys):
    xy=[((pt[0]-lon0)*mx,(pt[1]-lat0)*my) for pt in ring]
    if len(xy)>1 and xy[0]==xy[-1]: xy.pop()
    if len(xy)<3: continue
    bounds.extend(xy)
    n=len(xy)
    try:
        height=float(props.get("height") or 0)
    except (ValueError,TypeError):
        height=0
    if not 2<=height<=200:
        try: height=max(4,min(80,float(props.get("building:levels") or 2)*3.3))
        except (ValueError,TypeError): height=7
    verts=[(x,y,z) for z in (0,height) for x,y in xy]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new("building mesh")
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new("Building %d"%idx,mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(materials[idx%len(materials)])
if not bounds: raise SystemExit("No valid geometry")
xs=[v[0] for v in bounds];ys=[v[1] for v in bounds]
span=max(max(xs)-min(xs),max(ys)-min(ys),40)
center=Vector(((min(xs)+max(xs))/2,(min(ys)+max(ys))/2,0))
bpy.ops.object.camera_add(location=center+Vector((span*1.2,-span*1.5,span*1.7)))
cam=bpy.context.object
direction=center-cam.location
cam.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO'
cam.data.ortho_scale=span*2.0
bpy.context.scene.camera=cam
bpy.ops.object.light_add(type='AREA',location=center+Vector((-span,span,span*2)))
bpy.context.object.data.energy=1800
bpy.context.object.data.shape='DISK'
bpy.context.object.data.size=span
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=24
# Ubuntu's apt Blender may be compiled without OpenImageDenoiser.
# Disable both viewport and final-render denoising for portable CI renders.
scene.cycles.use_denoising=False
for view_layer in scene.view_layers:
    view_layer.cycles.use_denoising=False
scene.render.resolution_x=1400
scene.render.resolution_y=1000
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.filepath=str(Path(args.output).resolve())
scene.world.color=(0.35,0.35,0.35)
scene.render.image_settings.color_mode='RGBA'
bpy.ops.render.render(write_still=True)
print("Rendered",scene.render.filepath)
