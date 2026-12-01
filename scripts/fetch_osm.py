#!/usr/bin/env python3
"""Fetch downtown Bakersfield OSM geometry into a static site dataset."""
import json, time, urllib.parse, urllib.request
from pathlib import Path
query = '[out:json][timeout:90];(way["building"](35.3690,-119.0265,35.3792,-119.0115);way["highway"~"^(primary|secondary|tertiary|residential|service|unclassified|living_street|pedestrian)$"](35.3690,-119.0265,35.3792,-119.0115););out geom;'
endpoints = [
    'https://overpass.nchc.org.tw/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
]
for url in endpoints:
    try:
        request = urllib.request.Request(url, data=urllib.parse.urlencode({'data':query}).encode(), headers={'User-Agent':'SmallBako/0.1 (OSM static data project)'})
        with urllib.request.urlopen(request, timeout=110) as response:
            payload = json.load(response)
        elements = [e for e in payload.get('elements',[]) if e.get('geometry') and (e.get('tags',{}).get('building') or e.get('tags',{}).get('highway'))]
        buildings = sum('building' in e.get('tags',{}) for e in elements)
        roads = sum('highway' in e.get('tags',{}) for e in elements)
        if buildings < 10 or roads < 5:
            raise ValueError(f'Incomplete dataset: {buildings} buildings, {roads} roads')
        out = Path('data/downtown.json');out.parent.mkdir(parents=True,exist_ok=True)
        out.write_text(json.dumps({'elements':elements},separators=(',',':')))
        print(f'Saved {buildings} buildings, {roads} roads, {out.stat().st_size} bytes from {url}')
        break
    except Exception as exc:
        print(f'{url}: {exc}', flush=True)
        time.sleep(2)
else:
    raise SystemExit('All Overpass endpoints failed; no fake data committed')
