#!/usr/bin/env python3
"""Snapshot real bus GTFS-RT and community Amtrak positions for Small Bako.

No generated locations. Sources are credited; invalid, stale or unpositioned
vehicles are excluded. The published site reads the data-only transit-feed
branch so visitors never contact providers directly.
"""
from __future__ import annotations
import datetime as dt
import json
import math
import os
import urllib.request
from pathlib import Path
from google.transit import gtfs_realtime_pb2

OUTPUT=Path(os.getenv("TRANSIT_OUTPUT","/tmp/small-bako-transit.json"))
CENTER=(35.3733,-119.0187)
NOW=dt.datetime.now(dt.timezone.utc)
SOURCES=[
 ("Golden Empire Transit (GET)","https://get.connexionz.net/rtt/public/utility/gtfsrealtime.aspx/vehicleposition"),
 ("Kern Transit","https://api.goswift.ly/real-time/kern-transit/gtfs-rt-vehicle-positions"),
]
AMTRAKER=[
 "https://api.amtraker.com/v3/trains",
 "https://api-v3.amtraker.com/v3/trains",
]
HEADERS={"User-Agent":"SmallBako/1.0 public Bakersfield mini map (https://github.com/orlandochaidez/small-bako)",
         "Accept":"application/json, application/x-protobuf, application/octet-stream"}
def finite(value):
    try:
        n=float(value)
        return n if math.isfinite(n) else None
    except (TypeError,ValueError):return None

def timestamp(value):
    if isinstance(value,(int,float)) or str(value).replace('.','',1).isdigit():
        t=finite(value)
        if t is not None:
            if t>1e11:t/=1000
            if t>1e9:
                try:return dt.datetime.fromtimestamp(t,dt.timezone.utc)
                except (ValueError,OverflowError,OSError):return None
    if isinstance(value,str):
        try:return dt.datetime.fromisoformat(value.replace("Z","+00:00")).astimezone(dt.timezone.utc)
        except (ValueError,TypeError):return None
    return None

def iso(d):return d.isoformat(timespec="seconds").replace("+00:00","Z")

def recent(stamp,max_age=720):
    return stamp is not None and -120<=(NOW-stamp).total_seconds()<=max_age

def near(lat,lon,pad=.3):
    return 35.3525-pad<=lat<=35.3792+pad and -119.0265-pad<=lon<=-119.0115+pad

def request_bytes(url,size=4_000_000):
    req=urllib.request.Request(url,headers=HEADERS)
    with urllib.request.urlopen(req,timeout=22) as response:
        if response.status!=200:raise RuntimeError("HTTP "+str(response.status))
        raw=response.read(size+1)
    if len(raw)>size:raise ValueError("Response unusually large")
    return raw

def collect_buses():
    out=[];reports=[]
    for agency,url in SOURCES:
        report={"agency":agency,"source_url":url,"status":"unavailable"}
        try:
            feed=gtfs_realtime_pb2.FeedMessage()
            feed.ParseFromString(request_bytes(url))
            if not feed.HasField("header") or not feed.header.gtfs_realtime_version:
                raise ValueError("Not a GTFS realtime feed")
            feed_time=timestamp(feed.header.timestamp) if feed.header.HasField("timestamp") else None
            if feed_time is not None and not recent(feed_time):
                raise ValueError("Stale GTFS realtime header")
            seen=0
            for entity in feed.entity:
                if not entity.HasField("vehicle") or not entity.vehicle.HasField("position"):continue
                bus=entity.vehicle
                lat,lon=finite(bus.position.latitude),finite(bus.position.longitude)
                if lat is None or lon is None or not near(lat,lon):continue
                if abs(lat)>90 or abs(lon)>180:continue
                obs=timestamp(bus.timestamp) if bus.HasField("timestamp") else feed_time
                if not recent(obs):continue
                heading=finite(bus.position.bearing) if bus.position.HasField("bearing") else None
                speed=finite(bus.position.speed) if bus.position.HasField("speed") else None
                route=(bus.trip.route_id if bus.HasField("trip") else "")[:30]
                trip=(bus.trip.trip_id if bus.HasField("trip") else "")[:70]
                direction=(bus.trip.direction_id if bus.HasField("trip") and bus.trip.HasField("direction_id") else None)
                ident=(bus.vehicle.id or entity.id or "")[:60]
                if not ident:continue
                out.append({
                    "id":agency[:3].upper()+":"+ident,
                    "agency":agency,"route":route,
                    "trip_id":trip,
                    "direction_id":direction,
                    "lat":round(lat,6),"lon":round(lon,6),
                    "bearing":round(heading%360,1) if heading is not None else None,
                    "speed_mps":round(speed,2) if speed is not None and 0<=speed<50 else None,
                    "observed_at":iso(obs),"source_url":url,
                })
                seen+=1
            report.update(status="ok",nearby=seen,feed_at=iso(feed_time) if feed_time else None)
        except Exception as e:
            print(f"{agency} feed unavailable: {e}",flush=True)
            report["reason"]=str(e)[:120]
        reports.append(report)
    return out,reports

def collect_trains():
    reports=[];out=[]
    for url in AMTRAKER:
        try:
            data=json.loads(request_bytes(url,3_500_000))
            if not isinstance(data,dict):raise ValueError("Expected train dictionary")
            usable=0
            for num,runs in data.items():
                if not isinstance(runs,list):continue
                for record in runs:
                    if not isinstance(record,dict):continue
                    if str(record.get("provider","Amtrak")).lower() not in ("amtrak","amtk"):continue
                    if record.get("trainState") not in ("Active",None):continue
                    lat,lon=finite(record.get("lat")),finite(record.get("lon"))
                    if lat is None or lon is None or not near(lat,lon):continue
                    observed=timestamp(record.get("lastValTS") or record.get("updatedAt"))
                    if not recent(observed,900):continue
                    identifier=str(record.get("trainID") or f"{num}-{record.get('createdAt','')}")[:50]
                    if not identifier:continue
                    velocity=finite(record.get("velocity"))
                    out.append({
                        "id":identifier,"number":str(record.get("trainNum") or num)[:20],
                        "route":str(record.get("routeName") or "Amtrak")[:100],
                        "lat":round(lat,6),"lon":round(lon,6),
                        "heading":str(record.get("heading") or "")[:4],
                        "speed_mph":round(velocity,1) if velocity is not None and 0<=velocity<150 else None,
                        "observed_at":iso(observed),"source_url":"https://amtraker.com",
                    });usable+=1
            reports.append({"agency":"Amtraker (unofficial Amtrak observations)","source_url":url,
                            "status":"ok","nearby":usable})
            return out,reports
        except Exception as e:
            print("Amtraker feed failed:",e,flush=True)
            reports.append({"agency":"Amtraker","source_url":url,"status":"unavailable",
                            "reason":str(e)[:120]})
    return [],reports

def main():
    buses,bus_reports=collect_buses()
    trains,train_reports=collect_trains()
    payload={
        "updated_at":iso(NOW),
        "scope":"Bakersfield vicinity; only observed vehicles inside actual mini-map extent are painted",
        "bus_source":"Golden Empire Transit and Kern Transit published GTFS-Realtime vehicle feeds",
        "train_source":"Amtraker community API; not official Amtrak",
        "bus_attribution":"Real-time GTFS vehicle observations: Golden Empire Transit (GET), Kern Transit",
        "train_attribution":"Train positions from Amtraker (https://amtraker.com), ODC-By 1.0",
        "disclaimer":"Snapshot positions are delayed and may be inaccurate or unavailable. No fabricated live vehicles, not for trip planning or safety decisions.",
        "buses":buses,"trains":trains,"feeds":bus_reports+train_reports
    }
    OUTPUT.parent.mkdir(parents=True,exist_ok=True)
    OUTPUT.write_text(json.dumps(payload,separators=(",",":"))+"\n",encoding="utf-8")
    print("Snapshot",iso(NOW),"GET/Kern buses",len(buses),"observed Amtrak",len(trains),flush=True)
    for r in payload["feeds"]:print(r["agency"],r["status"],r.get("nearby",0),flush=True)

if __name__=="__main__":main()
