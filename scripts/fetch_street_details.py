#!/usr/bin/env python3
"""Fetch source-grounded OSM street fixtures for Small Bako's real streets.

One-time/monthly GitHub Actions export, NEVER runtime OSM API calls from visitors.
Real geographic positions only: mapped crossing/traffic-signal/tree/entrance nodes,
mapped walking paths and surface parking polygons. No inferred crossings, traffic
signal states, exact sidewalks or unverified trees.
"""
from __future__ import annotations
import datetime as dt
import json
import math
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

SOUTH,WEST,NORTH,EAST=35.3525,-119.0265,35.3792,-119.0115
OUT=Path('data/street-details.json')
HEADERS={'User-Agent':'SmallBako/1.0 (public OSM static downtown fixture extract; github.com/orlandochaidez/small-bako)'}
TAG_KEEP=('crossing','crossing:markings','traffic_signals','entrance','surface','footway','parking','name')
MAX_POINTS=1800
MAX_PATHS=700
MAX_AREAS=180
def kind(tags):
    h=tags.get('highway','')
    if h=='traffic_signals':return 'signal'
    if h=='crossing':return 'crossing'
    if h=='stop':return 'stop'
    if tags.get('natural')=='tree':return 'tree'
    if tags.get('entrance') in ('main','yes','designated','public'):return 'entrance'
    return None

def pathkind(tags):
    h=tags.get('highway','')
    if h in ('footway','path','pedestrian'):
        return 'sidewalk' if tags.get('footway')=='sidewalk' else 'crossing_path' if tags.get('footway')=='crossing' else 'footpath'
    return None

def get(south,north):
    bbox=f'{WEST},{south:.7f},{EAST},{north:.7f}'
    url='https://api.openstreetmap.org/api/0.6/map?'+urllib.parse.urlencode({'bbox':bbox})
    req=urllib.request.Request(url,headers=HEADERS)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req,timeout=75) as response:
                raw=response.read(12_000_001)
            if len(raw)>12_000_000:
                raise ValueError('OSM bbox response too large')
            return ET.fromstring(raw)
        except Exception:
            if attempt==2:raise
            time.sleep(4*(attempt+1))

def main():
    point_map={};paths={};areas={}
    for chunk in range(4):
        south=SOUTH+(NORTH-SOUTH)*chunk/4-(.0001 if chunk else 0)
        north=SOUTH+(NORTH-SOUTH)*(chunk+1)/4+(.0001 if chunk<3 else 0)
        root=get(south,north)
        coords={}
        for node in root.findall('node'):
            oid=int(node.attrib['id'])
            lat=float(node.attrib['lat']);lon=float(node.attrib['lon'])
            coords[oid]=(lat,lon)
            if not (SOUTH<=lat<=NORTH and WEST<=lon<=EAST):continue
            tags={tag.attrib['k']:tag.attrib['v'] for tag in node.findall('tag')}
            k=kind(tags)
            if k:
                point_map[oid]={'id':oid,'kind':k,'lat':round(lat,7),'lon':round(lon,7),
                                'tags':{key:tags[key][:55] for key in TAG_KEEP if key in tags}}
        for way in root.findall('way'):
            tags={tag.attrib['k']:tag.attrib['v'] for tag in way.findall('tag')}
            oid=int(way.attrib['id'])
            refs=[int(n.attrib['ref']) for n in way.findall('nd')]
            if len(refs)<2 or len(refs)>250 or any(ref not in coords for ref in refs):continue
            geo=[coords[r] for r in refs]
            if not any(SOUTH<=lat<=NORTH and WEST<=lon<=EAST for lat,lon in geo):continue
            line=pathkind(tags)
            if line:
                paths[oid]={'id':oid,'kind':line,'geometry':[[round(lat,7),round(lon,7)] for lat,lon in geo],
                            'surface':str(tags.get('surface') or '')[:30]}
            parking=tags.get('amenity')=='parking' or tags.get('landuse')=='parking'
            if parking and len(geo)>=4 and refs[0]==refs[-1]:
                # Surface parking only. Rooftop and underground parking would
                # falsely hide mapped ground geometry; don't depict those.
                if tags.get('parking') not in ('underground','multi-storey','rooftop'):
                    areas[oid]={'id':oid,'kind':'surface_parking',
                                'geometry':[[round(lat,7),round(lon,7)] for lat,lon in geo]}
        print('OSM strip',chunk+1,':',len(point_map),'point fixtures,',
              len(paths),'paths,',len(areas),'parking areas',flush=True)
    # Only actual, source-identified nodes: a dense tree should not become
    # an invented pattern of trees along an entire road.
    priority={'signal':0,'crossing':1,'stop':2,'entrance':3,'tree':4}
    points=sorted(point_map.values(),key=lambda p:(priority[p['kind']],p['id']))[:MAX_POINTS]
    walks=sorted(paths.values(),key=lambda x:(x['kind']!='crossing_path',x['id']))[:MAX_PATHS]
    lots=sorted(areas.values(),key=lambda x:x['id'])[:MAX_AREAS]
    if len(points)+len(walks)+len(lots)<15:
        raise ValueError('OSM street details incomplete; previous snapshot preserved')
    counts={}
    for p in points:counts[p['kind']]=counts.get(p['kind'],0)+1
    for p in walks:counts[p['kind']]=counts.get(p['kind'],0)+1
    counts['surface_parking']=len(lots)
    result={
        'source':'OpenStreetMap contributors',
        'source_url':'https://www.openstreetmap.org/copyright',
        'license':'ODbL-1.0',
        'updated_at':dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
        'scope':'Downtown Bakersfield to Brundage Lane',
        'notice':'Only source-mapped physical features. Sidewalk widths, crossing stripes and signal appearance are stylized; no live signal state or claim of completeness. Decorative cars/trees elsewhere are not mapped fixtures.',
        'counts':counts,'points':points,'paths':walks,'parking':lots,
    }
    text=json.dumps(result,separators=(',',':'))
    if len(text)>950_000:raise ValueError('Street fixture snapshot too large')
    OUT.parent.mkdir(exist_ok=True,parents=True)
    OUT.write_text(text,encoding='utf8')
    print('PASS:',counts,',',OUT.stat().st_size,'bytes',flush=True)

if __name__=='__main__':main()
