#!/usr/bin/env python3
"""Official parcel outlines plus *potential* unbuilt-land candidates.

Source: City of Bakersfield General/Cadastre/MapServer/1, APNs assigned by
Kern County. GIS geometry is simplified for illustration only. Candidates have
no *mapped* OSM/City building footprint over the visible portion of their lot;
that is not proof of vacancy, ownership, road access, or buildability.
No tax-mailing addresses, people, phone numbers, or inferred owner data.
"""
import datetime as dt
import json
import math
from pathlib import Path

from shapely.geometry import Polygon, box
from shapely.strtree import STRtree
from fetch_building_parcels import (
    MAP, SQFT_PER_DEGREE2, SOUTH, WEST, NORTH, EAST,
    collect, parcel_index, footprints,
)

OUT = Path("data/property-outlines.json")
REGION = box(WEST, SOUTH, EAST, NORTH)
MAX_VERTICES = 120
MAX_ITEMS = 14_000
MAX_BYTES = 3_500_000
M2_PER_DEGREE2 = SQFT_PER_DEGREE2 / 10.7639104


def visible_polygon(poly):
    clipped = poly.intersection(REGION)
    if clipped.is_empty:
        return None
    if clipped.geom_type == "MultiPolygon":
        clipped = max(clipped.geoms, key=lambda p: p.area)
    return clipped if isinstance(clipped, Polygon) else None


def polygon_ring(poly):
    """Return a compact, closed lat/lon ring for illustration, not surveying."""
    poly = visible_polygon(poly)
    if poly is None:
        return None
    # Approx. 0.28m simplification. Original GIS shapes classify buildings.
    poly = poly.simplify(.000003, preserve_topology=True)
    if poly.area < .00000000035 or len(poly.exterior.coords) > MAX_VERTICES:
        return None
    return [[round(lat, 7), round(lon, 7)] for lon, lat in poly.exterior.coords]


def has_mapped_building(parcel, building_polys, tree):
    """Ignore shared-edge contacts and tiny geometry slivers.

    A 4m² overlap and at least 3% of the mapped footprint is required.
    False means 'not detected in our mapped footprint snapshot', NOT vacant.
    """
    for index in tree.query(parcel):
        building = building_polys[int(index)]
        if parcel.intersection(building).area >= max(
            4.0 / M2_PER_DEGREE2, building.area * .03
        ):
            return True
    return False


def main():
    original = json.loads(MAP.read_text(encoding="utf-8"))
    building_polys = [p for _, p in footprints(original.get("elements") or [])]
    if len(building_polys) < 3700:
        raise ValueError("Mapped building footprints incomplete; keeping previous parcels")
    tree = STRtree(building_polys)
    polygons, data = parcel_index(collect())
    selected = {}
    for poly, meta in zip(polygons, data):
        ring = polygon_ring(poly)
        if ring is None:
            continue
        visible = visible_polygon(poly)
        building = has_mapped_building(visible, building_polys, tree)
        apn = meta["apn"]
        entry = selected.get(apn)
        candidate = {
            "apn": apn,
            "geometry": ring,
            "approx_sqft": meta["sqft"],
            "has_mapped_building": building,
            **({"address": meta["address"]} if meta["address"] else {}),
        }
        if entry:
            # One assessor APN may be published as more than one GIS feature.
            # Keep the largest geometry but never erase a detected building.
            detected = entry["has_mapped_building"] or building
            if len(ring) > len(entry["geometry"]):
                candidate["has_mapped_building"] = detected
                selected[apn] = candidate
            else:
                entry["has_mapped_building"] = detected
        else:
            selected[apn] = candidate

    parcels = sorted(selected.values(), key=lambda p: p["apn"])
    potential_count = sum(not p["has_mapped_building"] for p in parcels)
    if not 2200 <= len(parcels) <= MAX_ITEMS or potential_count < 20:
        raise ValueError(
            f"Incomplete City GIS parcel export ({len(parcels)} parcels, "
            f"{potential_count} candidates); keeping existing snapshot"
        )
    blob = {
        "source": "City of Bakersfield GIS Cadastre — county-assigned APNs",
        "source_url": "https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1",
        "updated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "scope": "Valid official APNs intersecting Downtown Bakersfield to Brundage Lane",
        "classification_complete": True,
        "candidate_rule": "No intersecting mapped building footprint (OSM + City GIS building snapshot); NOT verified vacant",
        "mapped_building_source": "data/downtown.json — OSM and City GIS footprints",
        "candidate_count": potential_count,
        "notice": "Approximate visually simplified GIS parcel lines, NOT a survey. No mapped building is NOT proof of vacant or buildable land. Check imagery, structures, zoning, access, flood risks, utilities, permits, owner/title, and County/City records. No individual owner data is provided.",
        "parcels": parcels,
    }
    encoded = json.dumps(blob, separators=(",", ":"), ensure_ascii=False)
    if len(encoded.encode("utf-8")) > MAX_BYTES:
        raise ValueError(
            f"Parcel snapshot too large ({len(encoded.encode('utf-8'))} bytes); "
            "keeping previous snapshot"
        )
    OUT.write_text(encoded + "\n", encoding="utf-8")
    print(
        f"PASS: {len(parcels):,} unique official Kern-APN polygons, "
        f"{potential_count:,} no-mapped-footprint candidates, "
        f"{len(encoded):,} bytes; no personal owner data",
        flush=True,
    )


if __name__ == "__main__":
    main()
