#!/usr/bin/env python3
"""Refresh the static OpenStreetMap snapshot from downtown to Brundage Lane.

A single continuous bounding box keeps streets connected; no invented buildings.
This runs only in GitHub Actions, never per website visitor.
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

# South of Brundage to north downtown; corridor spans H Street, Chester and nearby blocks.
SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
bbox = f"{SOUTH},{WEST},{NORTH},{EAST}"
query = (
    '[out:json][timeout:120];('
    f'way["building"]({bbox});'
    f'way["highway"~"^(primary|secondary|tertiary|residential|service|'
    f'unclassified|living_street|pedestrian)$"]({bbox});'
    ');out geom;'
)

endpoints = [
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.nchc.org.tw/api/interpreter',
    'https://overpass-api.de/api/interpreter',
]

for url in endpoints:
    try:
        req = urllib.request.Request(
            url,
            data=urllib.parse.urlencode({'data': query}).encode(),
            headers={'User-Agent': 'SmallBako/0.2 (static OSM city illustration; https://github.com/orlandochaidez/small-bako)'},
        )
        with urllib.request.urlopen(req, timeout=145) as response:
            payload = json.load(response)

        elements = [
            e for e in payload.get('elements', [])
            if e.get('geometry') and
            (e.get('tags', {}).get('building') or e.get('tags', {}).get('highway'))
        ]
        buildings = [e for e in elements if e.get('tags', {}).get('building')]
        roads = [e for e in elements if e.get('tags', {}).get('highway')]

        # Don't accidentally replace the working downtown file with a failed,
        # clipped or incomplete result.
        south_buildings = [
            e for e in buildings
            if sum(p['lat'] for p in e['geometry']) / len(e['geometry']) < 35.3615
        ]
        if len(buildings) < 400 or len(roads) < 300 or len(south_buildings) < 20:
            raise ValueError(
                f'Incomplete southward extent: {len(buildings)} buildings, '
                f'{len(roads)} roads, {len(south_buildings)} southern buildings'
            )
        out = Path('data/downtown.json')
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps({'elements': elements}, separators=(',', ':')))
        print(
            f'Expanded map saved: {len(buildings)} buildings, {len(roads)} roads, '
            f'{len(south_buildings)} south-area buildings, {out.stat().st_size} bytes '
            f'from {url}; bbox {bbox}', flush=True
        )
        break
    except Exception as exc:
        print(f'{url}: {exc}', flush=True)
        time.sleep(3)
else:
    raise SystemExit('All Overpass endpoints failed; working map file was preserved')
