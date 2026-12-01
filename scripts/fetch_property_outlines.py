#!/usr/bin/env python3
"""Lightweight real cadastral outlines for Small Bako Property Explorer.

Source: City of Bakersfield public GIS General/Cadastre/MapServer/1, the same
source used for building->Kern APN joins. Only official APN polygon coordinates,
no guessed ownership, no mailbox/billing contact details. The output is a
simplified, bounded data snapshot for the existing Downtown–Brundage map.
"""
import datetime as dt
import json
import math
from pathlib import Path
from shapely.geometry import Polygon, box
from shapely.strtree import STRtree
from fetch_building_parcels import collect, parcel_index, SOUTH, WEST, NORTH, EAST

OUT = Path("data/property-outlines.json")
MATCHES = Path("data/building-parcels.json")
# Avoid large suburbs beyond current mini-city bounds or wildly detailed polygons.
REGION = box(WEST, SOUTH, EAST, NORTH)
MAX_VERTICES = 120
MAX_ITEMS = 4300
MAX_BYTES = 1_650_000

def polygon_ring(poly):
    polygon = poly.intersection(REGION)
    if polygon.is_empty:
        return None
    if polygon.geom_type == "MultiPolygon":
        polygon = max(polygon.geoms, key=lambda p: p.area)
    if not isinstance(polygon, Polygon):
        return None
    # Simplification ~0.28 m, not a surveyed legal boundary. Always keep the
    # original source polygon for APN matching; only simplify the artwork.
    polygon = polygon.simplify(.000003, preserve_topology=True)
    if polygon.area < .00000000035 or len(polygon.exterior.coords) > MAX_VERTICES:
        return None
    return [[round(lat,7),round(lon,7)] for lon,lat in polygon.exterior.coords]

def main():
    matching = json.loads(MATCHES.read_text(encoding="utf8"))
    associated = {p["apn"] for m in matching["records"].values()
                  for p in m.get("parcels",[]) if p.get("apn")}
    if len(associated) < 350:
        raise ValueError("APN building associations incomplete; previous outlines preserved")
    features = collect()
    polygons, data = parcel_index(features)
    selected = {}
    for poly, meta in zip(polygons, data):
        apn = meta["apn"]
        if apn not in associated:  # Explorer exposes building-linked parcels,
            continue             # not every private lot outside the tiny view.
        ring = polygon_ring(poly)
        if not ring:
            continue
        if apn not in selected or len(ring) > len(selected[apn]["geometry"]):
            selected[apn] = {
                "apn":apn, "geometry":ring,
                "approx_sqft":meta["sqft"],
                **({"address":meta["address"]} if meta["address"] else {})
            }
    parcels = sorted(selected.values(), key=lambda p:p["apn"])
    if not 350 <= len(parcels) <= MAX_ITEMS:
        raise ValueError(f"Unexpected usable official parcel count {len(parcels)}")
    blob = {
        "source":"City of Bakersfield GIS Cadastre — county-assigned APNs",
        "source_url":"https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1",
        "updated_at":dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "scope":"Downtown Bakersfield to Brundage Lane, matched building-associated APNs",
        "notice":"Approximate graphical property boundaries simplified from real City GIS parcel outlines; NOT a title survey, current ownership record, or legal boundary. No owner names, addresses for tax mailing, or guesses.",
        "parcels":parcels
    }
    text=json.dumps(blob,separators=(",",":"),ensure_ascii=False)
    if len(text)>MAX_BYTES:
        raise ValueError(f"Official parcel outlines too large: {len(text)} bytes")
    OUT.write_text(text+"\n",encoding="utf8")
    print(f"PASS: {len(parcels)} sourced official APN parcel outlines, {len(text):,} bytes",flush=True)

if __name__=="__main__":
    main()
