#!/usr/bin/env python3
"""Audit Small Bako OSM street snapshot against City of Bakersfield GIS.

Quality assurance only: do not silently overwrite mapped streets with city GIS.
City road-centerline material is read transiently; only review statistics and
potential OSM way IDs are published. No City geometry is republished.
"""
import collections
import datetime as dt
import json
import math
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

MAP = Path("data/downtown.json")
OUT = Path("data/street-audit.json")
CITY_URL = "https://gis.bakersfieldcity.us/webmaps/rest/services/General/Transportation/MapServer/4/query"
SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
LAT_SCALE = 111132
LON_SCALE = 111320 * math.cos(math.radians(35.367))
PUBLIC_KINDS = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street"}
ABBRS = {
 "STREET":"ST","ST":"ST","AVENUE":"AVE","AVE":"AVE","ROAD":"RD","RD":"RD",
 "BOULEVARD":"BLVD","BLVD":"BLVD","DRIVE":"DR","DR":"DR","LANE":"LN","LN":"LN",
 "PLACE":"PL","PL":"PL","COURT":"CT","CT":"CT","HIGHWAY":"HWY","HWY":"HWY",
 "PARKWAY":"PKWY","PKWY":"PKWY","TERRACE":"TER","TER":"TER",
 "NORTH":"N","SOUTH":"S","EAST":"E","WEST":"W","CIRCLE":"CIR","CIR":"CIR",
}
def canon(text):
    words=re.sub(r"[^0-9A-Za-z ]+"," ",str(text or "").upper()).split()
    return " ".join(ABBRS.get(w,w) for w in words)

def xy(p):
    return ((p[1]+119.0192)*LON_SCALE,(p[0]-35.3741)*LAT_SCALE)

def segment_distance(x,y,a,b):
    dx=b[0]-a[0];dy=b[1]-a[1];d2=dx*dx+dy*dy
    if d2<1e-10:return math.hypot(x-a[0],y-a[1])
    t=max(0.0,min(1.0,((x-a[0])*dx+(y-a[1])*dy)/d2))
    return math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)

def road_samples(geometry):
    pts=[xy((q["lat"],q["lon"])) for q in geometry]
    lengths=[math.dist(a,b) for a,b in zip(pts,pts[1:])]
    total=sum(lengths)
    if total<.1:return []
    result=[]
    for target_fraction in (.20,.50,.80):
        remaining=total*target_fraction
        for i,length in enumerate(lengths):
            if remaining<=length or i==len(lengths)-1:
                ratio=min(1,remaining/max(length,1e-9))
                a,b=pts[i],pts[i+1]
                result.append((a[0]+ratio*(b[0]-a[0]),a[1]+ratio*(b[1]-a[1])))
                break
            remaining-=length
    return result

def fetch_city_lines():
    results={}
    skipped_city_object_ids=[]
    successful_sections=[]
    failed_sections=[]
    headers={"User-Agent":"SmallBakoStreetQA/1.0 (https://github.com/orlandochaidez/small-bako)"}
    # This older ArcGIS deployment has inconsistent pagination. Ask for IDs
    # intersecting each small section, then retrieve by objectIds in batches.
    # This avoids the server's "Pagination is not supported" errors.
    sections=12
    for section in range(sections):
        low=SOUTH+(NORTH-SOUTH)*section/sections-.00008
        high=SOUTH+(NORTH-SOUTH)*(section+1)/sections+.00008
        bbox=f"{WEST},{low:.7f},{EAST},{high:.7f}"
        ids_query={
            "where":"1=1","geometry":bbox,
            "geometryType":"esriGeometryEnvelope",
            "spatialRel":"esriSpatialRelIntersects",
            "inSR":"4326","returnIdsOnly":"true","f":"json"
        }
        req=urllib.request.Request(
            CITY_URL+"?"+urllib.parse.urlencode(ids_query),headers=headers
        )
        try:
            with urllib.request.urlopen(req,timeout=48) as response:
                id_payload=json.load(response)
            if "error" in id_payload:
                raise RuntimeError(repr(id_payload["error"]))
            ids=id_payload.get("objectIds")
            if not isinstance(ids,list):
                raise RuntimeError("City GIS response lacked road IDs")
        except Exception as exc:
            print(f"City GIS slice {section+1}/{sections} failed: {exc}",flush=True)
            failed_sections.append(section+1)
            continue
        successful_sections.append(section+1)
        print(f"City GIS slice {section+1}/{sections}: {len(ids)} road IDs",flush=True)

        def pull_batch(chunk):
            if not chunk:return
            fields={
                "where":"1=1",
                "objectIds":",".join(str(value) for value in chunk),
                "outFields":"OBJECTID,NAME,PREFIX,SUFFIX,TYPE,CLASS",
                "returnGeometry":"true","outSR":"4326","f":"json",
            }
            try:
                req=urllib.request.Request(CITY_URL+"?"+urllib.parse.urlencode(fields),headers=headers)
                with urllib.request.urlopen(req,timeout=48) as response:
                    payload=json.load(response)
                if 'error' in payload:
                    raise RuntimeError(repr(payload.get('error')))
                features=payload.get("features")
                if not isinstance(features,list):
                    raise ValueError('Missing GIS feature list')
            except Exception as exc:
                if len(chunk)>1:
                    middle=len(chunk)//2
                    pull_batch(chunk[:middle])
                    pull_batch(chunk[middle:])
                    return
                skipped_city_object_ids.append(chunk[0])
                print(f"City GIS individual road {chunk[0]} could not be read: {exc}",flush=True)
                return
            for feature in features:
                a=feature.get("attributes") or {}
                geom=feature.get("geometry") or {}
                obj=a.get("OBJECTID")
                if obj is None:continue
                name=" ".join(str(a.get(f) or "").strip() for f in ("PREFIX","NAME","TYPE","SUFFIX")).strip()
                if not name:name=str(a.get("NAME") or "")
                paths=geom.get("paths") or []
                clean=[]
                for path in paths:
                    if len(path)<2:continue
                    clean.append([xy((v[1],v[0])) for v in path if len(v)>=2])
                if clean:results[obj]={"name":name,"key":canon(name),"paths":clean}

        for begin in range(0,len(ids),60):
            pull_batch(ids[begin:begin+60])
        time.sleep(.25)
    if len(results)<100:raise RuntimeError(f"Too few City GIS roads: {len(results)}; skipped {len(skipped_city_object_ids)}")
    print(f"City GIS downloaded {len(results)} unique features; {len(set(skipped_city_object_ids))} IDs could not be checked; {len(successful_sections)}/{sections} map sections queried",flush=True)
    return results, {
        "sections_total":sections,
        "sections_successful":successful_sections,
        "sections_failed":failed_sections,
        "unreadable_city_object_ids":len(set(skipped_city_object_ids)),
    }


def diagnose_city_gis():
    probes=[
        {"where":"1=1","returnCountOnly":"true","f":"json"},
        {"where":"1=1","outFields":"OBJECTID,NAME","returnGeometry":"false","resultRecordCount":"1","f":"json"},
        {"where":"1=1","outFields":"*","returnGeometry":"true","resultRecordCount":"1","f":"json"},
        {"where":"1=1","geometry":f"{WEST},{SOUTH},{EAST},{NORTH}","geometryType":"esriGeometryEnvelope","inSR":"4326","outFields":"*","returnGeometry":"true","resultRecordCount":"3","f":"json"},
    ]
    for i,params in enumerate(probes):
        try:
            url=CITY_URL+"?"+urllib.parse.urlencode(params)
            req=urllib.request.Request(url,headers={"User-Agent":"SmallBakoStreetQA/1.1"})
            with urllib.request.urlopen(req,timeout=20) as resp:data=json.load(resp)
            print(f"City GIS diagnostic {i+1}:",str({k:v for k,v in data.items() if k not in ("features","fields")})[:350],"features",len(data.get("features",[])),flush=True)
        except Exception as exc:
            print(f"City GIS diagnostic {i+1} failed:",str(exc)[:200],flush=True)

def make_grid(city):
    cell=90.0
    cells=collections.defaultdict(list)
    for feature in city.values():
        for path in feature["paths"]:
            for a,b in zip(path,path[1:]):
                if math.dist(a,b)<.01:continue
                x0,x1=sorted((a[0],b[0]));y0,y1=sorted((a[1],b[1]))
                for cx in range(int(math.floor((x0-1)/cell)),int(math.floor((x1+1)/cell))+1):
                    for cy in range(int(math.floor((y0-1)/cell)),int(math.floor((y1+1)/cell))+1):
                        cells[(cx,cy)].append((a,b,feature["key"],feature["name"]))
    return cells

def nearby(sample,grid):
    cell=90.;cx=int(math.floor(sample[0]/cell));cy=int(math.floor(sample[1]/cell))
    nearest=(float("inf"),"");same={}
    checked=set()
    for i in range(cx-1,cx+2):
        for j in range(cy-1,cy+2):
            for a,b,key,name in grid.get((i,j),()):
                # Segment endpoint references can legitimately repeat between cells.
                sid=(id(a),id(b),key)
                if sid in checked:continue
                checked.add(sid)
                distance=segment_distance(*sample,a,b)
                if distance<nearest[0]:nearest=(distance,name)
                same[key]=min(same.get(key,float("inf")),distance)
    return nearest,same

def audit():
    doc=json.loads(MAP.read_text())
    roads=[e for e in doc["elements"] if e.get("tags",{}).get("highway") and e.get("geometry")]
    kinds=collections.Counter(e["tags"]["highway"] for e in roads)
    names=sum(bool(e["tags"].get("name")) for e in roads)
    tagged_width=sum("width" in e["tags"] for e in roads)
    lanes=sum("lanes" in e["tags"] for e in roads)
    points_issues=[]
    duplicates=[]
    seen=set()
    for e in roads:
        id=e.get("id");points=e["geometry"]
        if id in seen:duplicates.append(id)
        seen.add(id)
        if len(points)<2:points_issues.append({"osm_way_id":id,"issue":"fewer than two coordinates"});continue
        if any(not(-119.06<p["lon"]<-119.0 and 35.33<p["lat"]<35.40) for p in points):
            points_issues.append({"osm_way_id":id,"issue":"geometry reaches outside local project limits"})
        if any(math.dist(xy((a["lat"],a["lon"])),xy((b["lat"],b["lon"])))<.1
               for a,b in zip(points,points[1:])):
            points_issues.append({"osm_way_id":id,"issue":"duplicate consecutive road coordinates"})
    report={
        "generated_at_utc":dt.datetime.now(dt.timezone.utc).isoformat(),
        "map_scope":"Downtown Bakersfield through Brundage Lane",
        "snapshot_source":"OpenStreetMap roadway centerlines (not surveyed pavement edges)",
        "total_osm_road_ways":len(roads),
        "named_osm_road_ways":names,
        "highway_types":dict(sorted(kinds.items())),
        "road_width_tag_count":tagged_width,
        "road_lane_tag_count":lanes,
        "unmapped_widths_use_visual_estimates":len(roads)-tagged_width-lanes,
        "duplicate_osm_way_ids":duplicates[:30],
        "geometry_review_candidates":points_issues[:30],
        "city_comparison":{"status":"not_run","city_gis_source":"https://gis.bakersfieldcity.us/webmaps/rest/services/General/Transportation/MapServer/4"},
    }
    try:
        city,coverage=fetch_city_lines()
        grid=make_grid(city)
        reviewed=matched=possible_name=geometry_issues=partial=0
        suspects=[]
        for e in roads:
            t=e["tags"]
            if t.get("highway") not in PUBLIC_KINDS or not t.get("name"):continue
            if t.get("access") in ("private","no"):continue
            mid_lat=sum(p['lat'] for p in e['geometry'])/len(e['geometry'])
            slice_index=min(12,max(1,math.ceil((mid_lat-SOUTH)/(NORTH-SOUTH)*12)))
            if slice_index not in coverage['sections_successful']:continue
            samples=[
                q for q in road_samples(e["geometry"])
                if WEST+.00015<=q[0]/LON_SCALE-119.0192<=EAST-.00015
                and SOUTH+.00015<=q[1]/LAT_SCALE+35.3741<=NORTH-.00015
            ]
            # OSM may return entire long roads extending outside our queried
            # city GIS box. Do not flag those unmatched outside portions.
            if len(samples)<2:continue
            reviewed+=1;key=canon(t["name"])
            close=names_ok=0;nearest_names=[]
            for sample in samples:
                nearest,similar=nearby(sample,grid)
                if nearest[0]<=22:close+=1
                if similar.get(key,float("inf"))<=22:names_ok+=1
                if nearest[0]<=22:nearest_names.append(nearest[1])
            issue=None
            if names_ok>=2:matched+=1
            elif close>=2:
                possible_name+=1;issue="possible name difference"
            elif close==0:
                geometry_issues+=1;issue="no city road centerline nearby (review)"
            else:partial+=1;issue="partial geometry/name match (review)"
            if issue:
                sample=samples[1]
                suspects.append({
                    "osm_way_id":e["id"],
                    "osm_name":t["name"],
                    "city_nearby_name":collections.Counter(nearest_names).most_common(1)[0][0] if nearest_names else None,
                    "kind":t["highway"],
                    "issue":issue,
                    "approximate_lat":round(sample[1]/LAT_SCALE+35.3741,6),
                    "approximate_lon":round(sample[0]/LON_SCALE-119.0192,6),
                })
        suspects.sort(key=lambda r:(r["issue"],r["osm_name"],r["osm_way_id"]))
        report["city_comparison"]={
            "status":"partial" if coverage['sections_failed'] or coverage['unreadable_city_object_ids'] else "completed",
            "coverage":coverage,
            "city_gis_source":CITY_URL.rsplit("/query",1)[0],
            "official_features_read":len(city),
            "named_public_osm_ways_checked":reviewed,
            "ways_with_2_or_more_matching_name_points_within_22m":matched,
            "potential_name_differences":possible_name,
            "possible_geometry_discrepancies":geometry_issues,
            "partial_matches":partial,
            "review_candidates":suspects[:40],
            "disclaimer":"Screening only; roads outside successful city GIS sections were excluded. City centerlines may have offsets, segmentation and naming differences. Listed ways are NOT confirmed errors.",
        }
    except Exception as error:
        print("City GIS comparison unavailable:",error,flush=True)
        diagnose_city_gis()
        report["city_comparison"]={
            "status":"unavailable","reason":str(error)[:260],
            "city_gis_source":CITY_URL.rsplit("/query",1)[0],
            "disclaimer":"No official verification took place. Map remains OSM-only.",
        }
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps(report,indent=2)+"\n")
    print("Street audit summary:",json.dumps({k:v for k,v in report.items() if k not in ("highway_types","geometry_review_candidates","duplicate_osm_way_ids")},default=str)[:5500],flush=True)

if __name__=="__main__":
    audit()
