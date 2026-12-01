#!/usr/bin/env python3
"""Collect REAL named Bakersfield businesses/POIs from OpenStreetMap.

No invented locations, hours, ratings or business names. A one-time OSM
bbox extract (four small pieces); browser reads static JSON on GitHub Pages.
OSM may have outdated or incomplete business listings.
"""
import json
import math
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

SOUTH,WEST,NORTH,EAST=35.3525,-119.0265,35.3792,-119.0115
OUT=Path("data/businesses.json")
SKIP_AMENITIES={
    "parking","parking_entrance","parking_space","toilets","waste_basket",
    "bench","shelter","vending_machine","drinking_water","recycling",
    "bicycle_parking","waste_disposal","post_box","telephone",
    "fire_hydrant","charging_station","clock","atm"
}
FOOD={"restaurant","cafe","fast_food","bar","pub","ice_cream","food_court","biergarten"}
SERVICES={"bank","pharmacy","dentist","doctors","clinic","veterinary","fuel","car_wash","car_rental","post_office","childcare"}
CULTURE={"theatre","cinema","arts_centre","library","community_centre","museum","nightclub","place_of_worship"}
LODGING={"hotel","motel","guest_house","hostel","camp_site"}
def classify(tags):
    shop=tags.get("shop")
    amenity=tags.get("amenity")
    tourism=tags.get("tourism")
    if not tags.get("name") or tags.get("disused")=="yes" or tags.get("abandoned")=="yes" or tags.get("construction")=="yes":return None
    if tags.get("disused:shop") or tags.get("disused:amenity") or tags.get("abandoned:shop"):return None
    if shop in ("vacant","yes","closed"):return None
    if amenity in SKIP_AMENITIES:return None
    if shop:
        return "food" if shop in ("bakery","butcher","deli","pastry","confectionery","coffee","beverages") else "shops"
    if amenity in FOOD:return "food"
    if amenity in SERVICES:return "services"
    if amenity in CULTURE:return "culture"
    if tourism in LODGING:return "lodging"
    if amenity in ("school","college","university","kindergarten","courthouse","townhall","police","fire_station"):return "civic"
    if tourism in ("museum","attraction","gallery","information"):return "culture"
    if tags.get("office") or amenity in ("studio","coworking_space"):return "services"
    if amenity in ("hospital","nursing_home","social_facility"):return "services"
    if amenity in ("marketplace",):return "shops"
    return None

def collect_chunk(south,north):
    bbox=f"{WEST},{south:.7f},{EAST},{north:.7f}"
    query=urllib.parse.urlencode({"bbox":bbox})
    url="https://api.openstreetmap.org/api/0.6/map?"+query
    req=urllib.request.Request(url,headers={"User-Agent":"SmallBako/0.5 (public mini map; https://github.com/orlandochaidez/small-bako)"})
    with urllib.request.urlopen(req,timeout=65) as response:body=response.read()
    root=ET.fromstring(body)
    coords={}
    pois={}
    for element in root.findall("node"):
        id=element.attrib.get("id")
        lat=float(element.attrib["lat"]);lon=float(element.attrib["lon"])
        coords[id]=(lat,lon)
        tags={t.attrib["k"]:t.attrib["v"] for t in element.findall("tag")}
        if classify(tags) and SOUTH<=lat<=NORTH and WEST<=lon<=EAST:
            pois[("node",id)]=(lat,lon,tags)
    for element in root.findall("way"):
        id=element.attrib["id"]
        tags={t.attrib["k"]:t.attrib["v"] for t in element.findall("tag")}
        if not classify(tags):continue
        points=[coords.get(e.attrib["ref"]) for e in element.findall("nd")]
        points=[p for p in points if p]
        if not points:continue
        lat=sum(p[0] for p in points)/len(points)
        lon=sum(p[1] for p in points)/len(points)
        if SOUTH<=lat<=NORTH and WEST<=lon<=EAST:
            pois[("way",id)]=(lat,lon,tags)
    print("POI slice",bbox,"candidate named locations",len(pois),flush=True)
    return pois

def main():
    found={}
    slices=4
    for index in range(slices):
        a=SOUTH+(NORTH-SOUTH)*index/slices-(.0001 if index else 0)
        b=SOUTH+(NORTH-SOUTH)*(index+1)/slices+(.0001 if index<slices-1 else 0)
        for retry in range(2):
            try:
                found.update(collect_chunk(a,b));break
            except Exception as err:
                print("POI slice",index,"retry",retry,"error",err,flush=True)
                if retry:raise
                time.sleep(3)
    data=[]
    for (osm_type,osm_id),(lat,lon,tags) in found.items():
        category=classify(tags)
        if not category:continue
        feature=tags.get("shop") or tags.get("amenity") or tags.get("tourism") or tags.get("office") or "business"
        name=tags["name"].strip()
        if not name or len(name)>140:continue
        addr=" ".join(str(tags.get(x) or "").strip() for x in ("addr:housenumber","addr:street")).strip()
        address=addr+((", "+tags.get("addr:city","Bakersfield")) if addr else "")
        data.append({
            "osm_type":osm_type,"osm_id":int(osm_id),
            "lat":round(lat,7),"lon":round(lon,7),
            "name":name,"category":category,"type":str(feature)[:64],
            "address":address[:160],
            "website":str(tags.get("website") or tags.get("contact:website") or "")[:180]
        })
    data.sort(key=lambda a:(a["category"],a["name"].casefold(),a["osm_id"]))
    cleaned=[]
    for p in data:
        if any(p["name"].casefold()==q["name"].casefold() and
               math.hypot((p["lat"]-q["lat"])*111132,(p["lon"]-q["lon"])*90500)<20
               for q in cleaned):continue
        cleaned.append(p)
    if len(cleaned)<25:
        raise ValueError("Unexpectedly few named map places; existing data preserved")
    OUT.parent.mkdir(exist_ok=True,parents=True)
    OUT.write_text(json.dumps({
        "source":"OpenStreetMap contributors",
        "license":"ODbL-1.0",
        "notice":"Business information may be outdated or incomplete. No opening-hours, rating, or active-business claim is made.",
        "scope":"Downtown Bakersfield to Brundage Lane",
        "places":cleaned
    },separators=(",",":")))
    print("Saved",len(cleaned),"named OSM places",OUT.stat().st_size,"bytes",flush=True)
    categories={}
    for p in cleaned:categories[p["category"]]=categories.get(p["category"],0)+1
    print("Categories:",categories,flush=True)

if __name__=="__main__":main()
