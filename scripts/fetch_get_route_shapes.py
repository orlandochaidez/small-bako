#!/usr/bin/env python3
"""Publish real Golden Empire Transit GTFS route shape polylines.

Only coordinates from GET's published shapes.txt, joined through scheduled
trips.txt shape_id + route_id. Never synthesize street routes from stop points
and never claim the colored lines show current live bus positions. Clip only
segments intersecting Small Bako's Downtown–Brundage corridor.
"""
import datetime as dt
import json
import math
from collections import defaultdict, Counter
from pathlib import Path
from shapely.geometry import LineString,box
from fetch_transit_stops import download, rows, clean, valid_hex, SOUTH,WEST,NORTH,EAST
OUT=Path("data/get-route-shapes.json")
BOUND=box(WEST,SOUTH,EAST,NORTH)
MAX_BYTES=750_000
def simplified_tracks(coords):
    # Shapely clipping preserves line sections inside the map; no fabricated
    # connector segments between disconnected parts of an official route.
    path=LineString(coords)
    if path.is_empty or not path.intersects(BOUND):return []
    part=path.intersection(BOUND)
    segments=list(part.geoms) if part.geom_type=="MultiLineString" else [part]
    out=[]
    for seg in segments:
        if seg.geom_type!="LineString" or seg.length < .00004:continue
        points=seg.simplify(.000008,preserve_topology=False).coords
        if len(points)>360:continue
        out.append([[round(lat,7),round(lon,7)] for lon,lat in points])
    return out
def main():
    archive,url=download()
    if not any(name.lower().split("/")[-1]=="shapes.txt" for name in archive.namelist()):
        raise ValueError("GET official published GTFS lacks shapes.txt; refusing invented route lines")
    route_info={}
    for r in rows(archive,"routes.txt"):
        rid=clean(r.get("route_id"),65)
        if not rid:continue
        route_info[rid]={
            "id":rid,"short_name":clean(r.get("route_short_name"),25),
            "long_name":clean(r.get("route_long_name"),120),
            "color":"#"+r["route_color"].upper() if valid_hex(r.get("route_color","")) else "#598579"
        }
    shapes_for_route=defaultdict(Counter)
    for t in rows(archive,"trips.txt"):
        rid=t.get("route_id","");sid=t.get("shape_id","")
        if rid in route_info and sid:shapes_for_route[rid][sid]+=1
    if not shapes_for_route:raise ValueError("No GTFS trip-to-route shape associations")
    interested=set().union(*(list(counter.keys()) for counter in shapes_for_route.values()))
    coords=defaultdict(list)
    for x in rows(archive,"shapes.txt"):
        sid=x.get("shape_id")
        if sid not in interested:continue
        try:
            lat=float(x["shape_pt_lat"]);lon=float(x["shape_pt_lon"])
            rank=int(float(x.get("shape_pt_sequence","0")))
        except (ValueError,KeyError,TypeError):continue
        if not math.isfinite(lat) or not math.isfinite(lon) or not (-120<lon<-118 and 34<lat<37):continue
        coords[sid].append((rank,lon,lat))
    tracks={}
    for sid,pts in coords.items():
        pts.sort(key=lambda x:x[0])
        if len(pts)<2:continue
        # Only the real GTFS coordinates.  Simplification removes redundant
        # waypoints but retains the bus agency's actual route shape.
        tracks[sid]=simplified_tracks([(lon,lat) for _,lon,lat in pts])
    output=[]
    for rid,r in sorted(route_info.items(),key=lambda x:(x[1]["short_name"],x[0])):
        seen=set();segments=[];ids=shapes_for_route.get(rid,Counter())
        # All distinct official shapes for a route, not just one direction.
        for sid,_ in ids.most_common(14):
            for path in tracks.get(sid,[]):
                key=tuple(map(tuple,path))
                if key in seen:continue
                seen.add(key);segments.append(path)
        if segments:
            output.append({**r,"segments":segments,"shape_count":len(segments)})
    if len(output)<2 or sum(len(x["segments"]) for x in output)<5:
        raise ValueError("Insufficient route shapes intersect map bounds; no publish")
    result={"source":"Golden Empire Transit (GET) official published GTFS shapes.txt",
            "source_url":url,"updated_at":dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "scope":"Clipped to Downtown Bakersfield–Brundage Lane illustrated map",
            "notice":"Officially published scheduled route paths, NOT live bus locations or verified currently operating service. Routes are clipped at the map boundary.",
            "routes":output}
    raw=json.dumps(result,separators=(",",":"),ensure_ascii=False)
    if len(raw)>MAX_BYTES:
        raise ValueError(f"GTFS routes {len(raw)} bytes exceed 750KB safe cap")
    OUT.write_text(raw+"\n",encoding="utf8")
    print("PASS:",len(output),"real GET published routes,",
          sum(len(x["segments"]) for x in output),"agency shape sections,",
          len(raw),"bytes",flush=True)
if __name__=="__main__":main()
