#!/usr/bin/env python3
"""Export official City of Bakersfield ZONE districts as a small, optional overlay.

The City GIS General/LandUse MapServer/7 layer publishes actual zoning polygon
areas with ZONE, DESCRIPTION, JURISDICTION and STATUS. Clip to Small Bako bounds.
Never infer zoning by nearby use, business name or parcel APN. No owners.
"""
from __future__ import annotations
import datetime as dt
import json, math, re, time, urllib.parse, urllib.request
from pathlib import Path
from shapely.geometry import shape, box, Polygon, MultiPolygon

SOUTH,WEST,NORTH,EAST=35.3525,-119.0265,35.3792,-119.0115
AREA=box(WEST,SOUTH,EAST,NORTH)
SOURCE="https://gis.bakersfieldcity.us/webmaps/rest/services/General/LandUse/MapServer/7"
OUT=Path("data/zoning.json")
PAGE=250
MAX_OUTPUT=1_300_000
FIELDS="OBJECTID,ZONE,DESCRIPTION,SpecificPlan,JURISDICTION,STATUS,LEGEND"

def category(zone,description):
    # Local district family labels, not a legal interpretation of permitted use.
    z=str(zone or "").upper().strip()
    d=str(description or "").lower()
    if z.startswith(("MX-","MIX","WM-MX")) or "mixed-use" in d or "mixed use" in d:
        return "mixed"
    if z.startswith(("C-","CO","CB","WM-CO","WM-GC","WM-TC","CP")) or \
       "commercial" in d or ("office" in d and "zone" in d):
        return "commercial"
    if z.startswith(("M-","I-","IND","WM-IND")) or "industrial" in d or "manufactur" in d:
        return "industrial"
    if z.startswith(("R-","R1","R2","R3","R4","MH","TT","WM-R","P.U.D")) or \
       "dwelling" in d or "residential" in d or "mobile home" in d:
        return "residential"
    if z in ("RE","OS","OS-P","O-S","PK","PARK") or "recreation" in d or "open space" in d or "park zone" in d:
        return "open_space"
    if z in ("P","HOSP","PF","PS","GOV","S","WM-SU") or \
       "public" in d or "hospital" in d or "civic" in d:
        return "public"
    return "other"

def request(south,north,offset):
    args=dict(where="1=1",
              geometry=f"{WEST},{south:.7f},{EAST},{north:.7f}",
              geometryType="esriGeometryEnvelope",
              inSR="4326",outSR="4326",
              spatialRel="esriSpatialRelIntersects",
              outFields=FIELDS,
              returnGeometry="true",
              f="geojson",
              resultOffset=str(offset),resultRecordCount=str(PAGE),
              orderByFields="OBJECTID ASC")
    url=SOURCE+"/query?"+urllib.parse.urlencode(args)
    for attempt in range(3):
        try:
            req=urllib.request.Request(url,headers={"User-Agent":"SmallBako/1.0 (public municipal zone map; github.com/orlandochaidez/small-bako)","Accept":"application/json,application/geo+json"})
            with urllib.request.urlopen(req,timeout=75) as response:
                raw=response.read(8_000_001)
            if len(raw)>8_000_000:raise ValueError("Overlarge zoning response")
            data=json.loads(raw)
            if "error" in data:raise ValueError("City GIS error: "+str(data["error"])[:250])
            if not isinstance(data.get("features"),list):raise ValueError("Missing GeoJSON features")
            return data["features"]
        except Exception:
            if attempt==2:raise
            time.sleep(2*(attempt+1))

def collect():
    result={}
    for strip in range(3):
        lo=SOUTH+(NORTH-SOUTH)*strip/3-(.00006 if strip else 0)
        hi=SOUTH+(NORTH-SOUTH)*(strip+1)/3+(.00006 if strip<2 else 0)
        offset=0
        for page in range(25):
            features=request(lo,hi,offset)
            for feature in features:
                oid=(feature.get("properties") or {}).get("OBJECTID")
                if isinstance(oid,int) and oid>0:result[oid]=feature
            print("Zoning strip",strip+1,"page",page+1,":",len(features),"features; unique",len(result),flush=True)
            if len(features)<PAGE:break
            offset+=PAGE
        else:raise ValueError("Zoning paging limit exceeded")
    if len(result)<5:raise ValueError("Incomplete zoning data; no publish")
    return result.values()

def rings(geometry):
    try:
        polygon=shape(geometry)
        if not polygon.is_valid:polygon=polygon.buffer(0)
        clipped=polygon.intersection(AREA)
        if clipped.is_empty:return []
        pieces=list(clipped.geoms) if clipped.geom_type=="MultiPolygon" else [clipped]
        out=[]
        for part in pieces:
            if not isinstance(part,Polygon) or part.area<.0000000002:continue
            part=part.simplify(.000004,preserve_topology=True)
            # Exterior and holes retained; Canvas uses evenodd fill.
            loops=[part.exterior]+list(part.interiors)
            polygons=[]
            for loop in loops:
                if len(loop.coords)>450:continue
                polygons.append([[round(lat,7),round(lon,7)] for lon,lat in loop.coords])
            if polygons and len(polygons[0])>=4:
                out.append(polygons)
        return out
    except Exception:return []

def main():
    features=[]
    for item in collect():
        props=item.get("properties") or {}
        zone=str(props.get("ZONE") or "").strip()[:25]
        if not zone:continue
        polygons=rings(item.get("geometry"))
        if not polygons:continue
        description=str(props.get("DESCRIPTION") or props.get("LEGEND") or "").strip()[:130]
        jurisdiction=str(props.get("JURISDICTION") or "").strip()[:50]
        if jurisdiction not in ("COB","KC","COS",""):jurisdiction="other"
        status=str(props.get("STATUS") or "").strip()[:50]
        features.append(dict(
            id=props["OBJECTID"],
            code=zone,description=description,
            category=category(zone,description),
            jurisdiction=jurisdiction,status=status,
            geometry=polygons))
    if len(features)<5 or not any(f["category"]=="commercial" for f in features):
        raise ValueError("Official layer returned implausible zoning coverage")
    features.sort(key=lambda item:item["id"])
    counts={}
    for item in features:counts[item["category"]]=counts.get(item["category"],0)+1
    result={
        "source":"City of Bakersfield GIS LandUse - Zoning",
        "source_url":SOURCE,
        "updated_at":dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "scope":"Downtown Bakersfield to Brundage Lane illustration bounds",
        "notice":"GIS zoning districts, not a parcel-specific zoning certificate or permit determination. Boundaries simplified for display. Validate current zoning, planned overlays, jurisdiction and allowed uses with the relevant planning authority. 'Other' means no confident broad category mapping; not a legal zone designation.",
        "categories":counts,
        "features":features,
    }
    text=json.dumps(result,separators=(",",":"),ensure_ascii=False)
    if len(text)>MAX_OUTPUT:
        raise ValueError(f"Zone snapshot too large {len(text)} bytes; previous dataset preserved")
    OUT.write_text(text+"\n",encoding="utf8")
    print("PASS:",len(features),"official zoning districts",counts,len(text),"bytes",flush=True)

if __name__=="__main__":main()
