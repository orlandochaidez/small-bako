#!/usr/bin/env python3
"""Supplement mapped OSM places with high-confidence Overture Maps places.

Input:  data/businesses.json (existing OpenStreetMap snapshot)
        /tmp/small-bako-overture.geojson (Overture Places bbox export)
Output: data/businesses.json, preserving OSM identifiers and attribution.

OSM is ODbL; Overture Places is CDLA-Permissive/Apache depending on source.
Both are public map *observations*, not independently verified operating businesses.
"""
import datetime as dt
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

DATA = Path("data/businesses.json")
GEOJSON = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/small-bako-overture.geojson")
SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
MIN_CONFIDENCE = .85
TOP_LEVEL = {
    "food_and_drink": "food",
    "shopping": "shops",
    "services_and_business": "services",
    "lifestyle_services": "services",
    "health_care": "services",
    "travel_and_transportation": "services",
    "lodging": "lodging",
    "education": "civic",
    "community_and_government": "civic",
    "cultural_and_historic": "culture",
    "arts_and_entertainment": "culture",
    "sports_and_recreation": "culture",
}
IGNORE_NAMES = {"home", "office", "untitled", "unknown", "none", "business", "parking"}
IGNORE_CATEGORY = {"geographic_entities", "uncategorized", "residence", "residential_building", "private_residence"}
def cleaned_text(text, limit=150):
    return re.sub(r"\s+", " ", str(text or "")).strip()[:limit]

def normalize(text):
    return re.sub(r"[^a-z0-9]+", "", text.casefold())

def first_url(value):
    for item in (value if isinstance(value, list) else [value]):
        if isinstance(item, dict):
            item = item.get("url") or item.get("website") or item.get("value")
        if isinstance(item, str) and re.match(r"^https?://[^ ]+\.[^ ]+", item, re.I):
            return item[:240]
    return ""

def first_phone(value):
    for item in (value if isinstance(value, list) else [value]):
        if isinstance(item, dict):
            item = item.get("value") or item.get("number")
        if isinstance(item, str) and 7 <= len(item) <= 30 and re.fullmatch(r"[+0-9() .-]+", item):
            return item.strip()
    return ""

def classify(properties):
    taxonomy = properties.get("taxonomy") or {}
    if not isinstance(taxonomy, dict):
        taxonomy = {}
    hierarchy = taxonomy.get("hierarchy") or []
    if not isinstance(hierarchy, list):
        hierarchy = []
    top = next((x for x in hierarchy if x in TOP_LEVEL), None)
    primary = cleaned_text(taxonomy.get("primary") or properties.get("basic_category"), 70).lower()
    if primary in IGNORE_CATEGORY or any(t in IGNORE_CATEGORY for t in hierarchy):
        return None, primary
    if top:
        return TOP_LEVEL[top], primary
    # Compatibility with older snapshots without a taxonomy hierarchy.
    basic = cleaned_text(properties.get("basic_category"), 60).lower()
    if any(x in basic for x in ("restaurant", "cafe", "bakery", "coffee", "bar", "food", "eatery", "pizza", "diner")):
        return "food", primary or basic
    if any(x in basic for x in ("hotel", "motel", "lodging", "hostel")):
        return "lodging", primary or basic
    if any(x in basic for x in ("shop", "store", "market", "retail", "supermarket")):
        return "shops", primary or basic
    if any(x in basic for x in ("doctor", "dentist", "salon", "bank", "business", "office", "service", "auto", "repair")):
        return "services", primary or basic
    if any(x in basic for x in ("theatre", "theater", "museum", "church", "art", "park", "stadium")):
        return "culture", primary or basic
    if any(x in basic for x in ("school", "library", "government", "public", "courthouse")):
        return "civic", primary or basic
    return None, primary or basic

def make_record(feature):
    props = feature.get("properties") or {}
    geom = feature.get("geometry") or {}
    if geom.get("type") != "Point":
        return None
    coords = geom.get("coordinates") or []
    if len(coords) < 2 or not all(isinstance(x, (float, int)) for x in coords[:2]):
        return None
    lon, lat = coords[:2]
    if not (SOUTH <= lat <= NORTH and WEST <= lon <= EAST):
        return None
    confidence = props.get("confidence")
    if not isinstance(confidence, (int, float)) or not math.isfinite(confidence) or confidence < MIN_CONFIDENCE:
        return None
    if props.get("operating_status") in ("permanently_closed", "temporarily_closed"):
        return None
    names = props.get("names") or {}
    name = cleaned_text(names.get("primary") if isinstance(names, dict) else "", 140)
    if len(name) < 3 or normalize(name) in IGNORE_NAMES or name.lower() in IGNORE_NAMES:
        return None
    category, kind = classify(props)
    if not category:
        return None
    addresses = props.get("addresses") or []
    entry = next((a for a in addresses if isinstance(a, dict)), {}) if isinstance(addresses, list) else {}
    locality = cleaned_text(entry.get("locality"), 60)
    # Do not add apparently mis-geocoded locations outside Bakersfield.
    if locality and locality.casefold() not in ("bakersfield", "east bakersfield"):
        return None
    address = cleaned_text(entry.get("freeform"), 160)
    if address and locality and locality.casefold() not in address.casefold():
        address += ", " + locality
    website = first_url(props.get("websites"))
    # Require contact/address info unless Overture has very strong existence confidence.
    if not (address or website or confidence >= .95):
        return None
    identifier = cleaned_text(props.get("id") or feature.get("id"), 90)
    if not identifier:
        return None
    return {
        "overture_id": identifier,
        "source": "overture",
        "lat": round(lat, 7), "lon": round(lon, 7),
        "name": name,
        "category": category, "type": kind or "place",
        "address": address[:160],
        "website": website,
        "phone": first_phone(props.get("phones")),
        "confidence": round(confidence, 3),
    }

def distance_m(a, b):
    return math.hypot((a["lat"]-b["lat"])*111132, (a["lon"]-b["lon"])*90500)

def dedupe(places):
    # Preserve OSM identifiers, preferring OSM entries for matched features.
    output = []
    for p in places:
        if not isinstance(p, dict) or not p.get("name"):
            continue
        key = normalize(p["name"])
        if not key:
            continue
        duplicate = next((q for q in output
                          if normalize(q["name"]) == key and distance_m(p, q) < 65), None)
        if duplicate:
            # OSM is our original map; only enrich blank fields when the match is close.
            if p.get("source") == "overture" and duplicate.get("source") != "overture" and distance_m(p, duplicate) < 40:
                for field in ("address", "website", "phone"):
                    if not duplicate.get(field) and p.get(field):
                        duplicate[field] = p[field]
            continue
        output.append(p)
    return output

def main():
    osm = json.loads(DATA.read_text(encoding="utf-8"))
    raw = json.loads(GEOJSON.read_text(encoding="utf-8"))
    if raw.get("type") != "FeatureCollection" or not isinstance(raw.get("features"), list):
        raise ValueError("Overture export was not a GeoJSON FeatureCollection")
    extras = [p for feature in raw["features"] if (p := make_record(feature)) is not None]
    print("Overture high-confidence matched to corridor:", len(extras), flush=True)
    if len(extras) < 20:
        raise ValueError("Too few qualified Overture places; refusing to overwrite existing locations")
    old = [p for p in (osm.get("places") or []) if p.get("source") != "overture"]
    for place in old:
        place.setdefault("source", "osm" if place.get("osm_type") else "overture")
    extras.sort(key=lambda p: (-p["confidence"], p["name"].casefold()))
    merged = dedupe(old + extras)
    if len(merged) <= len(old):
        raise ValueError("No coverage gain beyond original OSM; refusing to overwrite existing dataset")
    merged.sort(key=lambda p: (p["category"], p["name"].casefold(), p["lat"], p["lon"]))
    payload = {
        "source": "OpenStreetMap contributors + Overture Maps Foundation",
        "license": "OSM: ODbL-1.0; Overture Places: CDLA-Permissive-2.0 / Apache-2.0 (source-dependent)",
        "notice": "Listings are mapped observations, not verified to be currently operating. Overture places may contain errors and duplicates.",
        "scope": "Downtown Bakersfield to Brundage Lane (illustrated footprint)",
        "updated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "places": merged
    }
    DATA.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Business coverage:", len(old), "OSM ->", len(merged), "combined", flush=True)
    print("Categories:", dict(Counter(p["category"] for p in merged)), flush=True)

if __name__ == "__main__":
    main()
