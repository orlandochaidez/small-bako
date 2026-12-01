#!/usr/bin/env python3
"""Public OpenStreetMap railway centerlines in Small Bako's existing footprint.

Rail linework is mapped, but animated rail vehicles are only a clearly marked
scene illustration unless an independently observed train is reported.
"""
import json,time,urllib.parse,urllib.request,xml.etree.ElementTree as ET
from pathlib import Path
SOUTH,WEST,NORTH,EAST=35.3525,-119.0265,35.3792,-119.0115
OUT=Path("data/railways.json")
HEADERS={"User-Agent":"SmallBako/1.0 (public mini map; https://github.com/orlandochaidez/small-bako)"}
def pull(a,b):
    bbox=f"{WEST},{a:.7f},{EAST},{b:.7f}"
    url="https://api.openstreetmap.org/api/0.6/map?"+urllib.parse.urlencode({"bbox":bbox})
    with urllib.request.urlopen(urllib.request.Request(url,headers=HEADERS),timeout=70) as response:
        body=response.read(10_000_000)
    root=ET.fromstring(body)
    coords={n.attrib["id"]:[float(n.attrib["lat"]),float(n.attrib["lon"])] for n in root.findall("node")}
    result={}
    for way in root.findall("way"):
        tags={tag.attrib["k"]:tag.attrib["v"] for tag in way.findall("tag")}
        if tags.get("railway") not in ("rail","light_rail","tram"):continue
        if tags.get("disused")=="yes" or tags.get("abandoned")=="yes" or tags.get("construction")=="yes":continue
        if tags.get("service") in ("yard","siding","spur"):continue
        pts=[coords[ref.attrib["ref"]] for ref in way.findall("nd") if ref.attrib["ref"] in coords]
        if len(pts)<2:continue
        if not any(SOUTH<=lat<=NORTH and WEST<=lon<=EAST for lat,lon in pts):continue
        result[int(way.attrib["id"])]={
            "id":int(way.attrib["id"]),"name":tags.get("name","")[:100],
            "kind":tags["railway"],"points":[[round(lat,7),round(lon,7)] for lat,lon in pts],
        }
    print("Rail slice",bbox,"segments:",len(result),flush=True)
    return result
def main():
    rail={}
    for i in range(4):
        a=SOUTH+(NORTH-SOUTH)*i/4-(.0001 if i else 0)
        b=SOUTH+(NORTH-SOUTH)*(i+1)/4+(.0001 if i<3 else 0)
        for attempt in range(3):
            try:
                rail.update(pull(a,b));break
            except Exception as e:
                print("Rail extract retry:",e,flush=True)
                if attempt==2:raise
                time.sleep(4)
    if not rail:
        raise RuntimeError("No real rail tracks found; keeping existing published data")
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps({"source":"OpenStreetMap contributors","license":"ODbL-1.0",
       "scope":"Downtown Bakersfield to Brundage Lane",
       "notice":"Track geometry is mapped; running trains are NOT inferred from rail presence.",
       "segments":list(rail.values())},separators=(",",":"))+"\n")
    print("Published real rail line segments",len(rail),flush=True)
if __name__=="__main__":main()
