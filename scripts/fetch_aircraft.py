#!/usr/bin/env python3
"""Fetch genuinely observed aircraft near Bakersfield.

Runs on GitHub Actions every 5 minutes, not per website visitor.
Each successful snapshot is committed to a separate data-only branch,
avoiding 12 GitHub Pages builds per hour. ODbL 1.0 attribution required.
"""
import datetime as dt
import json
import math
import os
import urllib.error
import urllib.request
from pathlib import Path

LAT,LON=35.3733,-119.0187
RADIUS_NM=35
OUT=Path(os.getenv("AIRCRAFT_OUTPUT","data/live-aircraft.json"))
SOURCES=[
 ("adsb.lol","https://api.adsb.lol/v2/point/35.3733/-119.0187/35"),
 ("adsb.fi","https://opendata.adsb.fi/api/v3/lat/35.3733/lon/-119.0187/dist/35"),
]

def value(raw):
    try:
        number=float(raw)
        return number if math.isfinite(number) else None
    except (TypeError,ValueError):
        return None

def poll():
    last_error=None
    for name,url in SOURCES:
        try:
            request=urllib.request.Request(
                url,headers={"User-Agent":"SmallBako/0.4 (public educational mini map; https://github.com/orlandochaidez/small-bako)",
                             "Accept":"application/json"})
            with urllib.request.urlopen(request,timeout=20) as response:
                if response.status!=200:raise RuntimeError("HTTP "+str(response.status))
                raw=response.read(2_000_000)
            data=json.loads(raw)
            aircraft=data.get("ac")
            if not isinstance(aircraft,list):raise ValueError("Missing ac array")
            now=value(data.get("now"))
            if now is None:now=dt.datetime.now(dt.timezone.utc).timestamp()
            if now>100_000_000_000:now/=1000
            stamp=dt.datetime.fromtimestamp(now,dt.timezone.utc)
            if abs((dt.datetime.now(dt.timezone.utc)-stamp).total_seconds())>600:
                raise ValueError("Feed timestamp older than 10 minutes")
            return name,stamp,aircraft
        except Exception as err:
            last_error=err
            print(f"{name} feed unavailable: {err}",flush=True)
    raise RuntimeError(f"No usable aircraft feed: {last_error}")

def process():
    name,stamp,items=poll()
    out=[]
    for a in items:
        if not isinstance(a,dict):continue
        lat,lon=value(a.get("lat")),value(a.get("lon"))
        seen=value(a.get("seen_pos"))
        if lat is None or lon is None or not (34.5<=lat<=36.3 and -120<=lon<=-118.3):continue
        if seen is not None and (seen<0 or seen>45):continue
        code=str(a.get("hex") or "").lower().strip()
        if not code or len(code)>16:continue
        alt=value(a.get("alt_baro"))
        if alt is None:alt=value(a.get("alt_geom"))
        on_ground=alt is None or a.get("alt_baro")=="ground"
        gs=value(a.get("gs"))
        track=value(a.get("track"))
        # A finite, fresh and observed lat/lon is essential. Do not fabricate it.
        out.append({
            "hex":code,
            "flight":str(a.get("flight") or "").strip()[:20],
            "registration":str(a.get("r") or "").strip()[:16],
            "type":str(a.get("t") or "").strip()[:16],
            "lat":round(lat,6),"lon":round(lon,6),
            "altitude_ft":round(alt) if alt is not None else None,
            "ground":on_ground,
            "speed_kt":round(gs,1) if gs is not None and 0<=gs<1100 else None,
            "heading":round(track%360,1) if track is not None else None,
            "seen_seconds":round(seen,1) if seen is not None else None,
        })
    report={
        "source":name,"license":"ODbL-1.0",
        "attribution":f"Aircraft position observations © {name} contributors; ODbL 1.0",
        "source_url":"https://www.adsb.lol/" if name=="adsb.lol" else "https://adsb.fi/",
        "observed_at":stamp.isoformat().replace("+00:00","Z"),
        "updated_at":dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00","Z"),
        "center":{"lat":LAT,"lon":LON,"radius_nm":RADIUS_NM},
        "aircraft":out,
        "disclaimer":"Approximate aircraft positions, delayed by feed coverage and GitHub refresh interval. Not for navigation or safety-critical use."
    }
    OUT.parent.mkdir(exist_ok=True,parents=True)
    OUT.write_text(json.dumps(report,separators=(",",":"))+"\n")
    print(f"Fetched {len(out)} positioned aircraft from {name}, observed {report['observed_at']}",flush=True)

if __name__=="__main__":
    process()
