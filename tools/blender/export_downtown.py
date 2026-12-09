"""Convert Small Bako's existing Overpass JSON to building GeoJSON for Blender.
python3 tools/blender/export_downtown.py
"""
import json
from pathlib import Path

root=Path(__file__).resolve().parents[2]
src=root/"data/downtown.json"
dst=root/"tools/blender/downtown-buildings.geojson"
data=json.loads(src.read_text())
features=[]
for element in data.get("elements",[]):
    tags=element.get("tags") or {}
    if not tags.get("building") or tags.get("building")=="no":
        continue
    geom=element.get("geometry") or []
    coords=[[p["lon"],p["lat"]] for p in geom if "lon" in p and "lat" in p]
    if len(coords)<3: continue
    if coords[0]!=coords[-1]: coords.append(coords[0])
    if len(coords)<4: continue
    features.append({"type":"Feature","properties":{"osm_id":element.get("id"),**tags},"geometry":{"type":"Polygon","coordinates":[coords]}})
dst.write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")))
print(f"Exported {len(features)} building footprints to {dst}")
