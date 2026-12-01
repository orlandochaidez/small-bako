#!/usr/bin/env python3
"""Build a static OSM street/building snapshot: Downtown Bakersfield to Brundage Lane.

Small one-time map extracts run in GitHub Actions, not from website visitors.
Use four small bounding boxes to stay below OSM API map size limits.
"""
import json
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
ALLOWED_HIGHWAYS = {
    'primary', 'secondary', 'tertiary', 'residential',
    'service', 'unclassified', 'living_street', 'pedestrian',
}
HEADERS = {'User-Agent': 'SmallBako/0.3 (static educational OSM map; https://github.com/orlandochaidez/small-bako)'}


def map_slice(south, north):
    bbox = f'{WEST},{south:.7f},{EAST},{north:.7f}'
    url = 'https://api.openstreetmap.org/api/0.6/map?' + urllib.parse.urlencode({'bbox': bbox})
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=70) as response:
        xml = response.read()
    root = ET.fromstring(xml)
    coords = {
        int(node.attrib['id']): (float(node.attrib['lat']), float(node.attrib['lon']))
        for node in root.findall('node')
    }
    elements = {}
    for way in root.findall('way'):
        tags = {tag.attrib['k']: tag.attrib['v'] for tag in way.findall('tag')}
        if not (tags.get('building') or tags.get('highway') in ALLOWED_HIGHWAYS):
            continue
        references = [int(node.attrib['ref']) for node in way.findall('nd')]
        if len(references) < 2 or any(ref not in coords for ref in references):
            continue
        geometry = [{'lat': coords[ref][0], 'lon': coords[ref][1]} for ref in references]
        feature_id = int(way.attrib['id'])
        elements[feature_id] = {
            'type': 'way', 'id': feature_id,
            'geometry': geometry, 'tags': tags,
        }
    print(f'Segment {bbox}: {len(elements)} roads/buildings, {len(xml)} bytes', flush=True)
    return elements


def validate(elements):
    buildings = [e for e in elements if e['tags'].get('building')]
    roads = [e for e in elements if e['tags'].get('highway') in ALLOWED_HIGHWAYS]
    south_buildings = [
        e for e in buildings
        if sum(p['lat'] for p in e['geometry']) / len(e['geometry']) < 35.3615
    ]
    south_roads = [
        e for e in roads
        if min(p['lat'] for p in e['geometry']) < 35.356
    ]
    print(
        f'Validation: {len(buildings)} buildings, {len(roads)} roads, '
        f'{len(south_buildings)} southern buildings, {len(south_roads)} southern roads',
        flush=True,
    )
    if len(buildings) < 400 or len(roads) < 300 or len(south_buildings) < 8 or len(south_roads) < 5:
        raise ValueError('Incomplete southward coverage; original downtown file preserved')


def main():
    combined = {}
    slices = 4
    for index in range(slices):
        a = SOUTH + (NORTH - SOUTH) * index / slices
        b = SOUTH + (NORTH - SOUTH) * (index + 1) / slices
        if index:
            a -= 0.0001
        if index < slices - 1:
            b += 0.0001
        last_error = None
        for attempt in range(2):
            try:
                combined.update(map_slice(a, b))
                break
            except Exception as exc:
                last_error = exc
                print(f'Map segment {index+1} failed (attempt {attempt+1}): {exc}', flush=True)
                time.sleep(3)
        else:
            raise RuntimeError(f'OSM segment {index+1} unavailable: {last_error}')
    elements = list(combined.values())
    validate(elements)
    out = Path('data/downtown.json')
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({'elements': elements}, separators=(',', ':')))
    print(f'Saved continuous map to Brundage Lane: {out.stat().st_size} bytes', flush=True)


if __name__ == '__main__':
    main()
