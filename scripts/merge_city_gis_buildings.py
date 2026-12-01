#!/usr/bin/env python3
"""Conservatively add city-mapped missing building footprints to Small Bako.

City source: Bakersfield GIS, General/Buildings/MapServer/0 (official public
Building General Structure Existing Site layer). Existing OSM buildings win;
only genuinely unoccupied polygons are accepted after Shapely overlap checks.
No generated footprints or fabricated heights/operating businesses.
"""
import argparse
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path
from shapely.geometry import Polygon, shape
from shapely.strtree import STRtree

URL = "https://gis.bakersfieldcity.us/webmaps/rest/services/General/Buildings/MapServer/0/query"
DATA = Path("data/downtown.json")
SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
MAX_EXTRA = 1100  # Keep the mini-city lightweight, prioritizing downtown.
METERS_PER_DEGREE2 = 111132 * 90600
SOURCE = "bakersfield_city_gis"
FIELDS = "OBJECTID,SOURCE_ID,SOURCE_DAT,COM_NAM_1,FAC_TYPE_1,STORIES"
def query(south, north, offset):
    params = {
        "where": "1=1",
        "geometry": f"{WEST},{south},{EAST},{north}",
        "geometryType": "esriGeometryEnvelope",
        "inSR": "4326", "outSR": "4326",
        "spatialRel": "esriSpatialRelIntersects",
        "outFields": FIELDS, "returnGeometry": "true",
        "f": "geojson", "resultOffset": str(offset),
        "resultRecordCount": "750", "orderByFields": "OBJECTID ASC"
    }
    url = URL + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={
        "User-Agent": "SmallBako/1.0 (open city GIS mini map; github.com/orlandochaidez/small-bako)",
        "Accept": "application/geo+json,application/json"
    })
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=65) as res:
                raw = res.read(8_000_001)
            if len(raw) > 8_000_000:
                raise ValueError("City GIS response unexpectedly large")
            result = json.loads(raw)
            if "error" in result:
                raise RuntimeError(str(result["error"])[:400])
            if not isinstance(result.get("features"), list):
                raise ValueError("City GIS did not return GeoJSON features")
            return result["features"]
        except Exception:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))

def collect():
    features = {}
    # Request smaller strips to keep ArcGIS pagination and output bounded.
    for k in range(4):
        south = SOUTH + (NORTH - SOUTH) * k / 4
        north = SOUTH + (NORTH - SOUTH) * (k + 1) / 4
        if k: south -= .00006
        if k < 3: north += .00006
        offset = 0
        for page in range(35):
            chunk = query(south, north, offset)
            added = 0
            for f in chunk:
                p = f.get("properties") or {}
                oid = p.get("OBJECTID")
                if not isinstance(oid, int) or oid <= 0:
                    continue
                if oid not in features:
                    added += 1
                features[oid] = f
            print("City GIS strip", k + 1, "page", page + 1, "records", len(chunk),
                  "new", added, flush=True)
            if len(chunk) < 750:
                break
            if not added:
                raise ValueError("City GIS ignored pagination; stopping safely")
            offset += 750
        else:
            raise ValueError("Unexpectedly large City GIS result; avoid partial coverage")
    if len(features) < 1000:
        raise ValueError("Incomplete City GIS response; refusing to overwrite OSM map")
    return list(features.values())

def polygon_of(feature):
    geometry = feature.get("geometry")
    if not isinstance(geometry, dict) or geometry.get("type") not in ("Polygon", "MultiPolygon"):
        return None
    try:
        p = shape(geometry)
        if not p.is_valid:
            p = p.buffer(0)
        if p.geom_type == "MultiPolygon":
            p = max(p.geoms, key=lambda x: x.area)
        if not isinstance(p, Polygon) or p.is_empty:
            return None
        area = p.area * METERS_PER_DEGREE2
        if not (18 < area < 120000):
            return None
        if len(p.exterior.coords) > 180:
            p = p.simplify(.0000035, preserve_topology=True)
        if len(p.exterior.coords) > 180 or len(p.exterior.coords) < 4:
            return None
        c = p.representative_point()
        if not (SOUTH <= c.y <= NORTH and WEST <= c.x <= EAST):
            return None
        return p
    except (TypeError, ValueError):
        return None

def osm_shapes(elements):
    original = []
    polys = []
    for element in elements:
        tags = element.get("tags") or {}
        if tags.get("small_bako:source") == SOURCE:
            continue  # Refresh old city extras rather than appending duplicates.
        original.append(element)
        if not tags.get("building"):
            continue
        pts = element.get("geometry") or []
        if len(pts) < 4:
            continue
        try:
            p = Polygon([(q["lon"], q["lat"]) for q in pts])
            if not p.is_valid: p = p.buffer(0)
            if p.is_empty: continue
            if p.geom_type == "MultiPolygon":
                polys.extend(p.geoms)
            elif isinstance(p, Polygon):
                polys.append(p)
        except (ValueError, KeyError, TypeError):
            continue
    return original, polys

def overlap_ratio(poly, tree, old):
    # Spatial intersection/containment; not just matching centroids or names.
    for i in tree.query(poly):
        candidate = old[int(i)]
        if not candidate.intersects(poly):
            continue
        inter = candidate.intersection(poly).area
        if inter / poly.area > .16 or inter / candidate.area > .52:
            return True
    return False

def import_features(features, outfile=DATA):
    previous = json.loads(outfile.read_text(encoding="utf-8"))
    elements = previous.get("elements") or []
    original, existing = osm_shapes(elements)
    count = sum(bool(e.get("tags", {}).get("building")) for e in original)
    if count < 3000 or len(original) < 4000:
        raise ValueError(f"Original map incomplete ({count} OSM buildings); no changes published")
    reference = STRtree(existing)
    possible = []
    for feat in features:
        p = polygon_of(feat)
        if p is None or overlap_ratio(p, reference, existing):
            continue
        props = feat.get("properties") or {}
        oid = props.get("OBJECTID")
        if not isinstance(oid, int) or oid <= 0:
            continue
        cx, cy = p.centroid.x, p.centroid.y
        # The first 1100 missing footprints are nearest to Downtown; the
        # southern part of the corridor still retains all original OSM ones.
        distance = math.hypot((cy - 35.3726) * 111132, (cx + 119.0192) * 90600)
        possible.append((distance, oid, p, props))
    possible.sort(key=lambda row: (row[0], row[1]))
    accepted, extras = [], []
    for _, oid, p, props in possible:
        if len(extras) >= MAX_EXTRA:
            break
        # Also reject duplicates inside City GIS itself.
        if accepted and overlap_ratio(p, STRtree(accepted), accepted):
            continue
        points = [{"lat": round(lat, 7), "lon": round(lon, 7)}
                  for lon, lat in p.exterior.coords]
        if len(points) < 4:
            continue
        tags = {
            "building": "yes",
            "small_bako:source": SOURCE,
            "small_bako:feature_id": str(oid),
        }
        source_date = str(props.get("SOURCE_DAT") or "").strip()
        if source_date:
            tags["small_bako:source_date"] = source_date[:20]
        # GIS commercial names are facility annotations, NOT verified active
        # tenants. Display as building name with explicit attribution.
        facility = str(props.get("COM_NAM_1") or "").strip()
        if len(facility) >= 4 and facility.lower() not in ("null", "none", "n/a", "unknown"):
            tags["name"] = facility[:75]
        floors = props.get("STORIES")
        if isinstance(floors, int) and 1 <= floors <= 55:
            tags["building:levels"] = str(floors)
        extras.append({
            "type": "way", "id": -(900000000000 + oid),
            "geometry": points, "tags": tags,
        })
        accepted.append(p)
    if not extras:
        raise ValueError("No non-overlapping city GIS footprints found; no publication")
    if len(extras) > MAX_EXTRA:
        raise ValueError("Unexpected supplemental footprint count")
    cleaned = original + extras
    outfile.write_text(json.dumps({
        "elements": cleaned,
        "small_bako_building_sources": {
            "osm_buildings": count,
            "city_gis_buildings": len(extras),
            "city_gis_source": "City of Bakersfield GIS — General/Buildings/MapServer/0",
            "city_gis_note": "Building footprint GIS records, not a current tenancy survey. OSM wins on overlaps.",
            "city_gis_limit": MAX_EXTRA,
        }
    }, separators=(",", ":")), encoding="utf-8")
    print(f"Buildings: {count} OSM + {len(extras)} non-overlapping official Bakersfield GIS; "
          f"{outfile.stat().st_size:,} bytes map data", flush=True)
    return len(extras)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--geojson", type=Path, help="Use existing city GIS sample instead of downloading")
    parser.add_argument("--output", type=Path, default=DATA)
    args = parser.parse_args()
    if args.geojson:
        data = json.loads(args.geojson.read_text(encoding="utf-8"))
        features = data.get("features", [])
    else:
        features = collect()
    import_features(features, args.output)

if __name__ == "__main__":
    main()
