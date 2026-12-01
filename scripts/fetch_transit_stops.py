#!/usr/bin/env python3
"""Build genuine GET bus stops and route assignments from its published GTFS zip.

Only mapped stop coordinates inside Small Bako's existing illustrated footprint.
Routes at a stop come from trips.txt + stop_times.txt; NO estimated arrivals,
vehicle routes, or stops are synthesized from road proximity.
"""
import csv
import io
import json
import math
import re
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

SOUTH, WEST, NORTH, EAST = 35.3525, -119.0265, 35.3792, -119.0115
OUTPUT = Path("data/transit-stops.json")
FEEDS = [
    "https://eta.getbus.org/rtt/public/utility/gtfs.aspx",
    "http://eta.getbus.org/rtt/public/utility/gtfs.aspx",
    "https://get.connexionz.net/rtt/public/utility/gtfs.aspx",
]
HEADERS = {
    "User-Agent": "SmallBako/1.0 (GET public GTFS display; https://github.com/orlandochaidez/small-bako)",
    "Accept": "application/zip,application/octet-stream,*/*",
}

def download():
    last = None
    for url in FEEDS:
        try:
            request = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(request, timeout=45) as response:
                body = response.read(18_000_001)
            if len(body) > 18_000_000:
                raise ValueError("Unusually large feed")
            if not zipfile.is_zipfile(io.BytesIO(body)):
                raise ValueError("Response is not a zipped static GTFS feed")
            print("GET GTFS downloaded from", url, len(body), "bytes", flush=True)
            return zipfile.ZipFile(io.BytesIO(body)), url
        except Exception as error:
            last = error
            print("GTFS feed candidate failed:", url, error, flush=True)
    raise RuntimeError("Unable to fetch real GET GTFS zip: " + str(last))

def rows(archive, name):
    matching = [n for n in archive.namelist() if n.lower().split("/")[-1] == name.lower()]
    if not matching:
        raise ValueError("Missing official GTFS " + name)
    with archive.open(matching[0]) as file:
        text = io.TextIOWrapper(file, encoding="utf-8-sig", newline="")
        for row in csv.DictReader(text):
            yield {str(k).strip(): (v or "").strip() for k, v in row.items() if k is not None}

def in_area(lat, lon):
    return SOUTH <= lat <= NORTH and WEST <= lon <= EAST

def clean(s, maxlen=150):
    return re.sub(r"\s+", " ", str(s or "")).strip()[:maxlen]

def valid_hex(s):
    return bool(re.fullmatch(r"[0-9a-fA-F]{6}", s))

def main():
    archive, url = download()
    routes = {}
    for r in rows(archive, "routes.txt"):
        rid = clean(r.get("route_id"), 65)
        if not rid:
            continue
        routes[rid] = {
            "id": rid,
            "short_name": clean(r.get("route_short_name"), 25),
            "long_name": clean(r.get("route_long_name"), 120),
            "color": "#" + r["route_color"] if valid_hex(r.get("route_color", "")) else "",
        }
    stops = {}
    for s in rows(archive, "stops.txt"):
        try:
            lat,lon = float(s["stop_lat"]),float(s["stop_lon"])
        except (KeyError,ValueError,TypeError):
            continue
        if not (math.isfinite(lat) and math.isfinite(lon) and in_area(lat,lon)):
            continue
        sid = clean(s.get("stop_id"), 65)
        name = clean(s.get("stop_name"), 145)
        if not sid or not name:
            continue
        # GTFS parent stations are useful as prominent, independently mapped markers.
        kind = "terminal" if s.get("location_type") == "1" or any(
            marker in name.casefold() for marker in ("transit center","transit centre","bus terminal","bus station")
        ) else "bus_stop"
        stops[sid] = {
            "id": sid, "name": name, "kind": kind,
            "lat": round(lat,7), "lon": round(lon,7),
            "platform_code": clean(s.get("platform_code"),20),
            "wheelchair_boarding": s.get("wheelchair_boarding","") if s.get("wheelchair_boarding","") in ("0","1","2") else "",
            "routes": [],
        }
    if len(stops) < 10:
        raise ValueError("Too few GET stops inside mapped footprint; old file preserved")

    stop_route_ids = defaultdict(set)
    if routes:
        trip_to_route = {}
        for t in rows(archive, "trips.txt"):
            tid, rid = t.get("trip_id",""),t.get("route_id","")
            if tid and rid in routes:
                trip_to_route[tid] = rid
        for t in rows(archive, "stop_times.txt"):
            sid=t.get("stop_id","")
            if sid not in stops:
                continue
            rid=trip_to_route.get(t.get("trip_id",""))
            if rid:
                stop_route_ids[sid].add(rid)
    for sid, stop in stops.items():
        ids = sorted(stop_route_ids.get(sid,()),key=lambda x:(
            (routes[x]["short_name"] or x).casefold(),x))
        stop["routes"] = [routes[r] for r in ids[:32]]

    output = {
        "source": "Golden Empire Transit (GET) published GTFS schedule dataset",
        "source_url": url,
        "scope": "Small Bako downtown-to-Brundage illustrated footprint",
        "notice": "Official published stop coordinates and scheduled stop-route associations; no promised operating status, live arrivals, or actual service forecast.",
        "stops": sorted(stops.values(),key=lambda s:(s["kind"]!="terminal",s["name"].casefold(),s["id"])),
        "routes": sorted(routes.values(),key=lambda r:(r["short_name"].casefold(),r["id"])),
        "nearby_stations": [{
            "name": "Bakersfield Amtrak Station",
            "address": "601 Truxtun Avenue, Bakersfield, CA 93301",
            "code": "BFD",
            "url": "https://www.amtrak.com/stations/bfd.html",
            "source": "Amtrak official station listing",
            "outside_illustrated_map": True,
        }],
    }
    OUTPUT.parent.mkdir(parents=True,exist_ok=True)
    OUTPUT.write_text(json.dumps(output,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf8")
    mapped = sum(bool(s["routes"]) for s in stops.values())
    terminal = [s["name"] for s in stops.values() if s["kind"]=="terminal"]
    print("Published",len(stops),"real GET stops",mapped,"with GTFS route assignments",
          "out of",len(routes),"routes. Terminals:",terminal[:12],flush=True)

if __name__ == "__main__":
    main()
