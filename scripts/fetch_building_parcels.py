#!/usr/bin/env python3
"""Match Small Bako's real mapped buildings to official City of Bakersfield parcels.

The city GIS parcel layer publishes Kern County-assigned APN/ATN identifiers,
not individual owner names. Do NOT infer owners from business names or buildings.
Do NOT ingest owner names, personal mailing addresses, or tax-roll PII.

A building may cover multiple parcels and a parcel may contain many buildings.
We use polygon intersection, not guessing from the nearest address.
"""
from __future__ import annotations

import datetime as dt
import json
import math
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import Polygon, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
MAP = ROOT / "data/downtown.json"
OUT = ROOT / "data/building-parcels.json"
SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
SOURCE = "https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1"
QUERY_URL = SOURCE + "/query"
PAGE_SIZE = 700
SQFT_PER_DEGREE2 = 111132 * (111320 * math.cos(math.radians(35.3741))) * 10.7639104
FIELDS = "OBJECTID,APN_ID,ATN_ID,ADDR_ID,SOURCE"


def pull(south: float, north: float, offset: int) -> list:
    params = {
        "where": "1=1",
        "geometry": f"{WEST},{south:.7f},{EAST},{north:.7f}",
        "geometryType": "esriGeometryEnvelope",
        "inSR": "4326", "outSR": "4326",
        "spatialRel": "esriSpatialRelIntersects",
        "outFields": FIELDS, "returnGeometry": "true",
        "f": "geojson", "resultOffset": str(offset),
        "resultRecordCount": str(PAGE_SIZE), "orderByFields": "OBJECTID ASC",
    }
    url = QUERY_URL + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={
        "User-Agent": "SmallBako/1.0 (public geographic parcel lookup; https://github.com/orlandochaidez/small-bako)",
        "Accept": "application/json,application/geo+json",
    })
    for retry in range(3):
        try:
            with urllib.request.urlopen(req, timeout=65) as response:
                raw = response.read(8_000_001)
            if len(raw) > 8_000_000:
                raise ValueError("Parcel response is too large")
            value = json.loads(raw)
            if "error" in value:
                raise RuntimeError("Bakersfield GIS: " + str(value["error"])[:250])
            features = value.get("features")
            if not isinstance(features, list):
                raise ValueError("Parcel endpoint did not return a GeoJSON feature array")
            return features
        except Exception:
            if retry == 2:
                raise
            time.sleep(2 * (retry + 1))


def collect() -> list:
    by_oid = {}
    for strip in range(4):
        south = SOUTH + (NORTH - SOUTH) * strip / 4 - (.00006 if strip else 0)
        north = SOUTH + (NORTH - SOUTH) * (strip + 1) / 4 + (.00006 if strip < 3 else 0)
        offset = 0
        for page in range(25):
            result = pull(south, north, offset)
            added = 0
            for feature in result:
                oid = (feature.get("properties") or {}).get("OBJECTID")
                if isinstance(oid, int) and oid > 0:
                    if oid not in by_oid:
                        added += 1
                    by_oid[oid] = feature
            print("Parcel strip", strip + 1, "page", page + 1,
                  "read", len(result), "new", added, flush=True)
            if len(result) < PAGE_SIZE:
                break
            if not added:
                raise ValueError("City GIS paging failed; retaining previous parcel data")
            offset += PAGE_SIZE
        else:
            raise ValueError("City parcel strip exceeded page safety limit")
    if len(by_oid) < 250:
        raise ValueError("Incomplete Bakersfield parcel data; no output written")
    return list(by_oid.values())


def valid_shape(geometry) -> Polygon | None:
    try:
        p = shape(geometry)
        if not p.is_valid:
            p = p.buffer(0)
        if p.geom_type == "MultiPolygon":
            p = max(p.geoms, key=lambda item: item.area)
        if not isinstance(p, Polygon) or p.is_empty or p.area < 1e-12:
            return None
        return p
    except (TypeError, ValueError, KeyError):
        return None


def normalized_apn(value) -> str | None:
    # The official City layer defines an eight-character APN; a blank, NEW,
    # CONDOLOT, or unknown designation must never appear as a real APN.
    number = re.sub(r"[-\s]", "", str(value or "").strip())
    return number if re.fullmatch(r"\d{8}", number) else None


def parcel_index(features):
    data = []
    polygons = []
    seen = set()
    for item in features:
        props = item.get("properties") or {}
        apn = normalized_apn(props.get("APN_ID"))
        p = valid_shape(item.get("geometry"))
        if not apn or p is None:
            continue
        identifier = str(props.get("OBJECTID") or "")
        if identifier in seen:
            continue
        seen.add(identifier)
        # No owner's name or personal mailing information is acquired.
        data.append({
            "apn": apn,
            "atn": re.sub(r"\D", "", str(props.get("ATN_ID") or ""))[:11],
            "address": str(props.get("ADDR_ID") or "").strip()[:70],
            "sqft": round(p.area * SQFT_PER_DEGREE2),
        })
        polygons.append(p)
    if len(polygons) < 200:
        raise ValueError("Too few usable APN polygons to match buildings")
    return polygons, data


def footprints(elements):
    for item in elements:
        if not (item.get("tags") or {}).get("building"):
            continue
        geometry = item.get("geometry") or []
        if len(geometry) < 4:
            continue
        try:
            poly = valid_shape({
                "type": "Polygon",
                "coordinates": [[[p["lon"], p["lat"]] for p in geometry]],
            })
        except (TypeError, KeyError):
            continue
        if poly is None:
            continue
        yield str(item["id"]), poly


def matches(building, polygons, data, tree):
    raw = []
    for index in tree.query(building):
        j = int(index)
        parcel = polygons[j]
        if not parcel.intersects(building):
            continue
        cover = parcel.intersection(building).area / building.area
        if cover < .15:
            continue
        raw.append((cover, data[j]))
    raw.sort(key=lambda t: t[0], reverse=True)
    if not raw:
        return None
    # Accept an unambiguous single APN only when the polygon contains at least
    # 75% of the actual building area (not merely the building's center).
    if raw[0][0] >= .75 and (len(raw) == 1 or raw[1][0] < .20):
        selected = raw[:1]
        association = "single_parcel"
    # A footprint across property lines is *not* one owned building: show all
    # significantly intersected APNs, explicitly labelled multiple parcels.
    elif len(raw) >= 2 and sum(x[0] for x in raw[:4]) >= .75:
        selected = raw[:4]
        association = "multiple_parcels"
    else:
        return None
    return {
        "association": association,
        "parcels": [
            {
                "apn": entry["apn"],
                "approx_sqft": entry["sqft"],
                "overlap_pct": round(cover * 100),
                **({"address": entry["address"]} if entry["address"] else {}),
            }
            for cover, entry in selected
        ],
    }


def main() -> None:
    original = json.loads(MAP.read_text(encoding="utf-8"))
    items = original.get("elements") or []
    buildings = list(footprints(items))
    if len(buildings) < 3700:
        raise ValueError("Map geometry is incomplete; refusing to publish parcel matches")
    features = collect()
    polys, data = parcel_index(features)
    tree = STRtree(polys)
    records = {}
    singles = multis = 0
    for building_id, poly in buildings:
        match = matches(poly, polys, data, tree)
        if match is not None:
            records[building_id] = match
            if match["association"] == "single_parcel":
                singles += 1
            else:
                multis += 1
    if len(records) < 200:
        raise ValueError("Insufficient reliable City GIS parcel/building matches; no output written")
    result = {
        "source": "City of Bakersfield GIS Cadastre: official county-assigned APNs",
        "source_url": SOURCE,
        "county_property_search_url": "https://www.kerncounty.com/government/departments/assessor-recorder/property/assessor-property-search",
        "county_gis_data_url": "https://www.kerncounty.com/government/departments/assessor-recorder/property/mapping-gis/gis-data",
        "as_of": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "notice": "APNs represent assessed LAND PARCELS; buildings may span multiple parcels. Map geometry is approximate, and NO owner names or mailing addresses are included. Verify title with current records.",
        "map_building_count": len(buildings),
        "matched_buildings": len(records),
        "single_parcel_matches": singles,
        "multiple_parcel_matches": multis,
        "records": records,
    }
    encoded = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
    if len(encoded) > 1_400_000:
        raise ValueError("Parcel output would be too big for lightweight GitHub Pages")
    OUT.parent.mkdir(exist_ok=True, parents=True)
    OUT.write_text(encoded + "\n", encoding="utf-8")
    print("PASS:", len(polys), "real city GIS parcels,", len(buildings), "buildings,",
          singles, "single APNs,", multis, "multi-APN matches; output",
          OUT.stat().st_size, "bytes", flush=True)


if __name__ == "__main__":
    main()
