/* Small Bako transit scene.
 * LIVE markers: timestamped observed GTFS-RT buses and unofficial Amtraker.
 * SCENE animation: deterministic illustrative miniature vehicles only on OSM
 * road/rail geometry; not scheduled services, GPS positions, or actual arrivals.
 * Refuses to show stale observations as live.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('transportLayer');
const ctx=canvas?.getContext('2d');
const busBtn=document.getElementById('busToggle');
const railBtn=document.getElementById('trainToggle');
const sceneBtn=document.getElementById('transitSceneToggle');
const liveBusCount=document.getElementById('liveBusCount');
const liveTrainCount=document.getElementById('liveTrainCount');
const transitStatus=document.getElementById('transitStatus');
const transportList=document.getElementById('transportList');
const railNote=document.getElementById('railNote');
const stopToggle=document.getElementById('stopsToggle');
const stopTour=document.getElementById('stopTour');
const stopsCount=document.getElementById('stopsCount');
const stopDetail=document.getElementById('stopDetail');
const outsideStation=document.getElementById('amtrakNearby');
if(!ctx||!busBtn||!railBtn)return;
const feedUrl='https://raw.githubusercontent.com/orlandochaidez/small-bako/transit-feed/data/live-transit.json';
const origin={lat:35.3741,lon:-119.0192};
const scaleLat=111132,scaleLon=111320*Math.cos(origin.lat*Math.PI/180);
const point=(lat,lon)=>({x:(lon-origin.lon)*scaleLon,z:-(lat-origin.lat)*scaleLat});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let busOn=true,trainOn=true,sceneOn=!reduced.matches;
let w=innerWidth,h=innerHeight,dpr=1;
let railways=[],sceneBuses=[],sceneTrains=[],feed=null,received=0,updating=false,painted={buses:0,trains:0,sceneBuses:0,sceneTrains:0};
let stops=[],stopPins=[],liveVehiclePins=[],routeCatalog=new Map(),stopsOn=true,selectedStop=null;
const rand=(seed)=>((Math.sin(seed*921.348+17.41)*43758.5453)%1+1)%1;
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);
}
function state(){return window.smallBakoTrafficState?.();}
function formatAge(s){
 if(s<120)return Math.max(0,Math.round(s))+'s ago';
 return Math.round(s/60)+' min ago';
}
function age(timestamp){const ms=Date.parse(timestamp||'');return Number.isFinite(ms)?(Date.now()-ms)/1000:Infinity;}
function visible(view,p,margin=45){
 const xy=view.project(p.x,p.z,0);
 return xy&&xy.x>-margin&&xy.x<w+margin&&xy.y>-margin&&xy.y<h+margin?xy:null;
}
function genSceneBuses(){
 const roads=state()?.roads||[];
 // These are model buses, not actual transit routes. Prefer substantial street segments.
 const sections=[];
 for(const r of roads){
  if(!['primary','secondary','tertiary','residential','unclassified'].includes(r.kind))continue;
  if(r.access==='private')continue;
  for(let k=1;k<r.p.length;k++){
   const a=r.p[k-1],b=r.p[k];
   const length=Math.hypot(b.x-a.x,b.z-a.z);
   if(length>90&&length<1100)sections.push({a,b,length,seed:r.id+k*271});
  }
 }
 sections.sort((a,b)=>rand(a.seed)-rand(b.seed));
 sceneBuses=sections.slice(0,24).map((s,i)=>({
  ...s,index:i,offset:rand(s.seed)*s.length,
  direction:i%3===0?-1:1,speed:8+i%4*1.5
 }));
}
function genSceneTrains(){
 const candidates=railways.filter(r=>r.points.length>=2&&r.length>140)
  .sort((a,b)=>b.length-a.length);
 sceneTrains=candidates.slice(0,Math.min(3,candidates.length)).map((s,i)=>({
  ...s,index:i,offset:rand(s.id)*s.length,
  direction:i%2?-1:1,speed:7+i*2,
 }));
}
function pathAt(segments,distance){
 if(!segments?.length)return null;
 let remaining=((distance%segments[segments.length-1].end)+segments[segments.length-1].end)%segments[segments.length-1].end;
 for(const s of segments){
  if(remaining<=s.len){
   const t=clamp(remaining/s.len,0,1);
   return {x:s.a.x+(s.b.x-s.a.x)*t,z:s.a.z+(s.b.z-s.a.z)*t,
           tx:(s.b.x-s.a.x)/s.len,tz:(s.b.z-s.a.z)/s.len};
  }
  remaining-=s.len;
 }
 return null;
}
function buildRail(segments){
 railways=segments.filter(s=>Array.isArray(s.points)&&s.points.length>=2).map(s=>{
  const points=s.points.map(p=>point(p[0],p[1])).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
  const pieces=[];let total=0;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],len=Math.hypot(a.x-b.x,a.z-b.z);
   if(len<.5||len>2500)continue;
   total+=len;pieces.push({a,b,len,end:total});
  }
  return {id:s.id,name:s.name||'Mapped railway',points,parts:pieces,length:total};
 }).filter(s=>s.length>25);
 genSceneTrains();
 if(railNote)railNote.textContent=railways.length+
   ' mapped rail segments · OSM track geometry, not live train routes';
}
async function loadRails(){
 try{
  const r=await fetch('./data/railways.json',{cache:'no-store'});
  if(!r.ok)throw Error('Railway data not published yet');
  const d=await r.json();
  if(!Array.isArray(d.segments))throw Error('Invalid rail linework');
  buildRail(d.segments);
 }catch(e){
  if(railNote)railNote.textContent='Mapped railway lines pending; no rail animation until real track geometry is available';
  console.warn('Small Bako rail map:',e.message);
 }
}
function drawRail(view){
 if(!trainOn)return;
 ctx.save();
 ctx.lineJoin='round';ctx.lineCap='round';
 for(const rail of railways){
  const projected=rail.points.map(p=>view.project(p.x,p.z,0));
  if(!projected.length)continue;
  ctx.beginPath();projected.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle='#4e5555a9';ctx.lineWidth=clamp(view.zoom*4,1.5,7);ctx.stroke();
  ctx.strokeStyle='#e6decba6';ctx.lineWidth=clamp(view.zoom*.8,.7,2);ctx.stroke();
 }
 ctx.restore();
}
function drawBus(x,y,angle,size,mode='live',route=''){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 const l=size*1.8,wh=size*.78;
 ctx.shadowColor='#172f384f';ctx.shadowBlur=mode==='live'?7:2;ctx.shadowOffsetY=2;
 ctx.fillStyle=mode==='live'?'#f7c66d':'#d1d8d2';ctx.strokeStyle=mode==='live'?'#2e697b':'#688477';
 ctx.lineWidth=mode==='live'?1.5:1.1;
 ctx.beginPath();ctx.roundRect(-l/2,-wh/2,l,wh,2.5);ctx.fill();ctx.stroke();
 ctx.shadowBlur=0;ctx.shadowOffsetY=0;
 ctx.fillStyle=mode==='live'?'#2c788e':'#75929a';
 ctx.fillRect(-l*.39,-wh*.35,l*.6,wh*.7);
 ctx.fillStyle='#fff1d2';ctx.fillRect(l*.32,-wh*.34,l*.1,wh*.68);
 ctx.fillStyle='#385959';ctx.beginPath();ctx.arc(-l*.31,-wh*.47,1.6,0,Math.PI*2);
 ctx.arc(l*.31,-wh*.47,1.6,0,Math.PI*2);ctx.fill();
 ctx.restore();
 if(mode==='live'&&route&&size>=7){
  ctx.save();ctx.font='700 10px system-ui';ctx.textAlign='center';
  ctx.fillStyle='#f9f7e4';ctx.fillRect(x-13,y-19,26,13);
  ctx.fillStyle='#244d5a';ctx.fillText(route.slice(0,5),x,y-9);ctx.restore();
 }
}
function drawTrain(x,y,angle,size,mode='live',number=''){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 const carLength=size*2.4,carWidth=size*.83,gap=carLength*.24;
 for(let i=2;i>=0;i--){
  const shift=-i*(carLength*.85+gap*.23);
  ctx.fillStyle=mode==='live'?'#f7dec1':'#e3dcd3';
  ctx.strokeStyle=mode==='live'?'#9a543e':'#747c80';ctx.lineWidth=mode==='live'?1.5:1;
  ctx.beginPath();ctx.roundRect(shift-carLength/2,-carWidth/2,carLength,carWidth,3);ctx.fill();ctx.stroke();
  ctx.fillStyle=mode==='live'?'#bd6c50':'#6d9a9e';ctx.fillRect(shift-carLength*.42,-carWidth*.25,carLength*.75,carWidth*.42);
  ctx.fillStyle='#cfebeb';ctx.fillRect(shift+carLength*.28,-carWidth*.23,carLength*.08,carWidth*.46);
 }
 ctx.restore();
 if(mode==='live'&&number&&size>=8){
  ctx.font='700 10px system-ui';ctx.fillStyle='#fff5df';
  ctx.fillRect(x-16,y-21,32,13);ctx.fillStyle='#713e34';ctx.textAlign='center';
  ctx.fillText('#'+number.slice(0,4),x,y-11);
 }
}
function headingAngle(view,wx,wz,bearing){
 const br=bearing*Math.PI/180,dx=Math.sin(br),dz=-Math.cos(br);
 const p=view.project(wx,wz,0),q=view.project(wx+dx*10,wz+dz*10,0);
 return Math.atan2(q.y-p.y,q.x-p.x);
}
const headings={N:0,NE:45,E:90,SE:135,S:180,SW:225,W:270,NW:315};
function paintReal(view){
 const stampAge=age(feed?.updated_at);
 if(!feed||stampAge>1200||stampAge< -120)return;
 if(busOn){
  for(const b of feed.buses||[]){
   const observedAge=age(b.observed_at);
   if(observedAge>720||observedAge< -120)continue;
   const p=point(b.lat,b.lon),screen=visible(view,p);
   if(!screen)continue;
   const angle=Number.isFinite(b.bearing)?
    headingAngle(view,p.x,p.z,b.bearing):0;
   drawBus(screen.x,screen.y,angle,clamp(view.zoom*6+4,8,17),'live',b.route);
   liveVehiclePins.push({x:screen.x,y:screen.y,kind:'bus',vehicle:b});
   painted.buses++;
  }
 }
 if(trainOn){
  for(const tr of feed.trains||[]){
   const observedAge=age(tr.observed_at);
   if(observedAge>900||observedAge< -120)continue;
   const p=point(tr.lat,tr.lon),screen=visible(view,p);
   if(!screen)continue;
   const br=headings[tr.heading?.toUpperCase()];
   const angle=Number.isFinite(br)?headingAngle(view,p.x,p.z,br):0;
   drawTrain(screen.x,screen.y,angle,clamp(view.zoom*6+4,8,17),'live',tr.number);
   liveVehiclePins.push({x:screen.x,y:screen.y,kind:'train',vehicle:tr});
   painted.trains++;
  }
 }
}
function paintScenes(view,dt){
 if(!sceneOn)return;
 if(busOn){
  for(const actor of sceneBuses){
   const road=actor;
   actor.offset=(actor.offset+actor.direction*actor.speed*dt+road.length)%road.length;
   const t=actor.offset/road.length;
   const wx=road.a.x+(road.b.x-road.a.x)*t,wz=road.a.z+(road.b.z-road.a.z)*t;
   const p=visible(view,{x:wx,z:wz},60);
   if(!p)continue;
   const q=view.project(wx+actor.direction*(road.b.x-road.a.x)/road.length*8,
                        wz+actor.direction*(road.b.z-road.a.z)/road.length*8,0);
   const angle=Math.atan2(q.y-p.y,q.x-p.x);
   drawBus(p.x,p.y,angle,clamp(view.zoom*4+2,5,11),'scene');
   painted.sceneBuses++;
  }
 }
 if(trainOn){
  for(const actor of sceneTrains){
   actor.offset=(actor.offset+actor.direction*actor.speed*dt+actor.length)%actor.length;
   const p=pathAt(actor.parts,actor.offset);if(!p)continue;
   const v=visible(view,p,70);if(!v)continue;
   const q=view.project(p.x+p.tx*actor.direction*8,p.z+p.tz*actor.direction*8,0);
   const angle=Math.atan2(q.y-v.y,q.x-v.x);
   drawTrain(v.x,v.y,angle,clamp(view.zoom*4+2,5,10),'scene');
   painted.sceneTrains++;
  }
 }
}


function presentVehicle(item,focus=true){
 if(!item?.vehicle)return;
 const p=item.vehicle;
 if(focus)window.smallBakoFocusPoint?.(p.lat,p.lon,2.65);
 const title=item.kind==='bus'?
  '🚌 '+(p.agency||'Transit vehicle')+' · '+routeLabel(p.route,p.agency):
  '🚆 Amtrak '+(p.number||'train')+' · '+(p.route||'route not reported');
 const observed=Number.isFinite(Date.parse(p.observed_at))?
  new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',
   hour:'numeric',minute:'2-digit'}).format(new Date(p.observed_at))+' Bakersfield time':'unknown';
 const information=document.getElementById('info');
 for(const target of [stopDetail,information].filter(Boolean)){
  target.replaceChildren();
  const heading=document.createElement('strong');heading.textContent=title;
  const desc=document.createElement('div');desc.style.margin='6px 0';
  const speed=item.kind==='bus'&&Number.isFinite(p.speed_mps)?
   ' · '+Math.round(p.speed_mps*2.23694)+' mph reported':
   item.kind==='train'&&Number.isFinite(p.speed_mph)?' · '+Math.round(p.speed_mph)+' mph reported':'';
  const trip=item.kind==='bus'&&p.trip_id?' · trip '+p.trip_id:'';
  desc.textContent='Last GPS observation '+observed+' ('+formatAge(age(p.observed_at))+')'+
   speed+trip;
  const note=document.createElement('div');note.style.fontSize='10px';
  note.textContent=item.kind==='bus'?'GTFS-Realtime position, route ID from vehicle feed; no ETA or arrival guarantee.':
   'Unofficial Amtraker community observation; may be delayed or incomplete.';
  const link=document.createElement('a');
  link.href=item.kind==='bus'?'https://getbus.org/':'https://amtraker.com/';
  link.target='_blank';link.rel='noopener noreferrer';
  link.textContent=item.kind==='bus'?'Agency service information':'Amtraker observations';
  target.append(heading,desc,note,link);target.hidden=false;
 }
}
function hitVehicle(x,y){
 let best=null,dist=19;
 for(const pin of liveVehiclePins){
  const d=Math.hypot(x-pin.x,y-pin.y);
  if(d<dist){best={kind:pin.kind,vehicle:pin.vehicle};dist=d;}
 }
 return best;
}
window.smallBakoTransitVehicleHitTest=hitVehicle;
window.smallBakoTransitShowVehicle=presentVehicle;

function routeLabel(id,agency){
 if(!id)return 'Unspecified route';
 if(agency&&!String(agency).includes('Golden Empire'))return 'Route '+id;
 const entry=routeCatalog.get(String(id));
 return entry?(('Route '+(entry.short_name||entry.id))+(entry.long_name?' · '+entry.long_name:'')):'Route '+id;
}
function stopRouteSummary(stop){
 return (stop.routes||[]).map(r=>(r.short_name||r.id)+(r.long_name?' '+r.long_name:'')).join(' · ');
}
function stopBadge(parent,route){
 const label=document.createElement('span');label.className='stopRouteBadge';
 label.textContent=route.short_name||route.id;
 label.title=route.long_name||'GET published route';
 parent.append(label);
}
function presentStop(stop,focus=false){
 if(!stop)return;
 if(stop.__cluster){
  window.smallBakoFocusPoint?.(stop.lat,stop.lon,Math.min(3.8,Math.max(2.5,(state()?.zoom||1)*1.8)));
  return;
 }
 if(focus)window.smallBakoFocusPoint?.(stop.lat,stop.lon,2.8);
 selectedStop=stop;
 const label=stop.kind==='terminal'?'GET transit center platform':'GET published bus stop';
 const info=document.getElementById('info');
 const content=[stopDetail,info].filter(Boolean);
 for(const el of content){
  el.replaceChildren();
  const header=document.createElement('strong');header.textContent='🚏 '+stop.name;
  const desc=document.createElement('div');
  desc.textContent=label+' · Stop ID '+stop.id+(stop.platform_code?' · Bay '+stop.platform_code:'');
  desc.style.margin='5px 0';
  const routeTitle=document.createElement('div');routeTitle.style.fontWeight='700';
  routeTitle.textContent=(stop.routes||[]).length?'Published route connections:':'Route assignment not available';
  const badges=document.createElement('div');
  for(const route of stop.routes||[])stopBadge(badges,route);
  const details=document.createElement('div');
  details.style.margin='4px 0';details.style.fontSize='10px';
  details.textContent='From GET static GTFS data · routes are scheduled associations, not live arrivals.';
  const links=document.createElement('div');
  links.style.marginTop='6px';
  const schedule=document.createElement('a');schedule.href='https://www.getbus.org/';
  schedule.target='_blank';schedule.rel='noopener noreferrer';
  schedule.textContent='GET schedules / trip planning';
  const directions=document.createElement('a');
  directions.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(stop.lat+','+stop.lon);
  directions.target='_blank';directions.rel='noopener noreferrer';
  directions.textContent=' · Directions';
  links.append(schedule,directions);
  el.append(header,desc,routeTitle,badges,details,links);
  el.hidden=false;
 }
}
function drawStops(view){
 stopPins=[];
 if(!stopsOn||!busOn||view.zoom<.68||!stops.length)return;
 const cells=new Map(),size=view.zoom<2.4?32:22;
 for(const stop of stops){
  const pos=visible(view,point(stop.lat,stop.lon),30);
  if(!pos)continue;
  const key=Math.floor(pos.x/size)+','+Math.floor(pos.y/size);
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push({stop,x:pos.x,y:pos.y});
 }
 for(const group of cells.values()){
  const x=group.reduce((n,s)=>n+s.x,0)/group.length;
  const y=group.reduce((n,s)=>n+s.y,0)/group.length;
  const main=group.find(s=>s.stop.id===selectedStop?.id)||group.find(s=>s.stop.kind==='terminal')||group[0];
  const cluster=group.length>1&&view.zoom<3.65;
  const r=cluster?12:main.stop.kind==='terminal'?11:7.5;
  ctx.save();ctx.shadowColor='#173e5169';ctx.shadowBlur=5;ctx.shadowOffsetY=2;
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=main.stop.id===selectedStop?.id?'#ffe9ad':'#f9f8ed';ctx.fill();
  ctx.strokeStyle='#327f85';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#226875';
  ctx.font=cluster?'700 10px system-ui':'700 '+(main.stop.kind==='terminal'?12:10)+'px system-ui';
  ctx.fillText(cluster?String(group.length):main.stop.kind==='terminal'?'T':'B',x,y);
  ctx.restore();
  stopPins.push({x,y,r,stop:cluster?
   {__cluster:true,lat:group.reduce((n,z)=>n+z.stop.lat,0)/group.length,
    lon:group.reduce((n,z)=>n+z.stop.lon,0)/group.length,count:group.length}:main.stop});
 }
}
function hitStop(x,y){
 if(!stopsOn||!busOn)return null;
 let nearest=null,dist=18;
 for(const item of stopPins){
  const d=Math.hypot(item.x-x,item.y-y);
  if(d<Math.max(17,item.r+6)&&d<dist){nearest=item.stop;dist=d;}
 }
 return nearest;
}
async function loadStops(){
 try{
  const response=await fetch('./data/transit-stops.json',{cache:'no-store'});
  if(!response.ok)throw Error('Agency stop file HTTP '+response.status);
  const data=await response.json();
  if(!Array.isArray(data.stops)||!Array.isArray(data.routes))throw Error('Unrecognized GTFS stop snapshot');
  stops=data.stops.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'
   &&Number.isFinite(p.lat)&&Number.isFinite(p.lon)
   &&p.lat>=35.3525&&p.lat<=35.3792&&p.lon>=-119.0265&&p.lon<=-119.0115);
  routeCatalog=new Map(data.routes.filter(p=>p&&p.id).map(p=>[String(p.id),p]));
  if(stopsCount)stopsCount.textContent=stops.length+' real GET stops/platforms · '+
   routeCatalog.size+' published routes · zoom/click pins for details';
  if(outsideStation&&data.nearby_stations?.length){
   const near=data.nearby_stations[0];
   // Actual station sits just outside current map geometry — no fake pin.
   outsideStation.replaceChildren();
   const title=document.createTextNode('🚉 Nearby: ');
   const link=document.createElement('a');
   link.href=near.url;link.target='_blank';link.rel='noopener noreferrer';
   link.textContent=near.name+' ('+near.code+')';
   const note=document.createTextNode(' · '+near.address+' · outside illustrated map boundary');
   outsideStation.append(title,link,note);
  }
  status();
 }catch(err){
  if(stopsCount)stopsCount.textContent='Official GET stop map unavailable · no invented stop pins';
  console.warn('Small Bako GET static stops:',err.message);
 }
}
function setStops(next){
 stopsOn=!!next;
 if(stopToggle){stopToggle.setAttribute('aria-pressed',String(stopsOn));
  stopToggle.textContent=stopsOn?'🚏 Hide stops':'🚏 Show stops';}
 if(!stopsOn){stopPins=[];selectedStop=null;if(stopDetail)stopDetail.hidden=true;}
}
stopToggle?.addEventListener('click',()=>setStops(!stopsOn));
stopTour?.addEventListener('click',()=>{
 if(!stopsOn)setStops(true);
 const terminal=stops.find(p=>p.name==='Downtown Transit Center')||stops.find(p=>p.kind==='terminal');
 if(terminal)presentStop(terminal,true);
});
window.smallBakoTransitStopHitTest=hitStop;
window.smallBakoTransitShowStop=presentStop;
window.smallBakoStopsState=()=>({
 loaded:stops.length>0,visible:stopPins.length,stops:stops.length,
 routes:routeCatalog.size,enabled:stopsOn,
 terminal:stops.find(p=>p.kind==='terminal')?.name||null,
 selectedId:selectedStop?.id||null,vehiclesVisible:liveVehiclePins.length
});

function status(){
 if(!transitStatus)return;
 const reports=feed?.feeds||[];
 const ageSecs=age(feed?.updated_at);
 const last=Number.isFinite(ageSecs)&&ageSecs<86400?formatAge(ageSecs):'not available';
 const live=Number.isFinite(ageSecs)&&ageSecs<1200;
 const get=reports.find(r=>r.agency?.includes('Golden Empire'));
 const kern=reports.find(r=>r.agency==='Kern Transit');
 const am=reports.find(r=>r.agency?.startsWith('Amtraker')&&r.status==='ok');
 const currentBuses=(live?(feed.buses||[]).filter(b=>age(b.observed_at)<720):[])
  .filter(b=>age(b.observed_at)>= -120);
 const currentTrains=(live?(feed.trains||[]).filter(t=>age(t.observed_at)<900):[])
  .filter(t=>age(t.observed_at)>= -120);
 const inMap=arr=>arr.filter(p=>p.lat>=35.3525&&p.lat<=35.3792&&p.lon>=-119.0265&&p.lon<=-119.0115);
 if(liveBusCount)liveBusCount.textContent=currentBuses.length+' recent nearby · '+inMap(currentBuses).length+' in city map';
 if(liveTrainCount)liveTrainCount.textContent=currentTrains.length+' recent nearby · '+inMap(currentTrains).length+' in city map';
 transitStatus.textContent='GPS feed '+last+' · GET '+(get?.status||'pending')+
  ' · Kern '+(kern?.status||'pending')+
  ' · Amtraker '+(am?'ok':(reports.some(r=>r.agency?.startsWith('Amtraker'))?'unavailable':'pending'));
 if(transportList){
  transportList.replaceChildren();
  if(!live){
   const row=document.createElement('small');row.textContent='No fresh live snapshot. Showing scene animation only if enabled.';
   transportList.append(row);
  }else{
   const near=[...inMap(currentBuses).map(p=>({p,kind:'bus'})),...inMap(currentTrains).map(p=>({p,kind:'train'}))].slice(0,8);
   for(const item of near){
    const b=document.createElement('button');b.type='button';b.className='transitItem';
    b.textContent=item.kind==='bus'?'🚌 '+item.p.agency+' · '+routeLabel(item.p.route,item.p.agency):
      '🚆 Amtrak '+item.p.number+' · '+item.p.route;
    b.title=(item.kind==='bus'?'GET/Kern route ID from GTFS-Realtime · ':'Unofficial train observation · ')+
     'Last reported '+formatAge(age(item.p.observed_at))+' · zoom to reported GPS';
    b.addEventListener('click',()=>presentVehicle({kind:item.kind,vehicle:item.p},true));
    transportList.append(b);
   }
   if(!near.length){
    const note=document.createElement('small');note.textContent='No buses or trains recently observed inside the miniature area.';
    transportList.append(note);
   }
  }
 }
}
async function refresh(){
 if(document.hidden||updating)return;updating=true;
 try{
  const response=await fetch(feedUrl+'?minute='+Math.floor(Date.now()/60000),{cache:'no-store'});
  if(!response.ok)throw Error('Transit snapshot HTTP '+response.status);
  const data=await response.json();
  if(!Array.isArray(data.buses)||!Array.isArray(data.trains)||!Array.isArray(data.feeds)||!Number.isFinite(Date.parse(data.updated_at)))
   throw Error('Unexpected transit feed format');
  const validator=(v)=>v&&Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&
   v.lat>=34.9&&v.lat<=35.9&&v.lon>=-119.5&&v.lon<=-118.7&&
   Number.isFinite(Date.parse(v.observed_at));
  data.buses=data.buses.filter(validator);data.trains=data.trains.filter(validator);
  feed=data;received=Date.now();
 }catch(e){
  if(!feed&&transitStatus)transitStatus.textContent='Real-time feed unavailable; scene icons are simulations';
  console.warn('Small Bako real transit:',e.message);
 }finally{updating=false;status();}
}
function configure(button,on,icon,name){
 button.setAttribute('aria-pressed',String(on));
 button.textContent=icon+' '+(on?'Hide '+name:'Show '+name);
}
function updateButtons(){
 configure(busBtn,busOn,'🚌','buses');
 configure(railBtn,trainOn,'🚆','trains');
 if(sceneBtn){
  sceneBtn.setAttribute('aria-pressed',String(sceneOn));
  sceneBtn.textContent=sceneOn?'🎨 Hide model motion':'🎨 Show model motion';
 }
}
busBtn.addEventListener('click',()=>{busOn=!busOn;updateButtons();});
railBtn.addEventListener('click',()=>{trainOn=!trainOn;updateButtons();});
sceneBtn?.addEventListener('click',()=>{sceneOn=!sceneOn;updateButtons();});
window.addEventListener('resize',resize);
window.addEventListener('small-bako-roads-ready',genSceneBuses);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
let last=0;
function tick(now){
 requestAnimationFrame(tick);
 if(document.hidden){last=now;return;}
 if(last&&now-last<32)return;
 const view=state();const dt=last?clamp((now-last)/1000,0,.07):0;last=now;
 if(!view?.ready)return;
 ctx.clearRect(0,0,w,h);liveVehiclePins=[];painted={buses:0,trains:0,sceneBuses:0,sceneTrains:0};
 drawRail(view);
 if(view.zoom>=.30){paintScenes(view,dt);drawStops(view);paintReal(view);}
}
window.smallBakoTransitState=()=>({
 ready:!!state()?.ready,railSegments:railways.length,
 sceneBusCount:sceneBuses.length,sceneTrainCount:sceneTrains.length,
 busOn,trainOn,sceneOn,
 observedBusCount:feed?.buses?.length||0,observedTrainCount:feed?.trains?.length||0,
 feedAgeSeconds:age(feed?.updated_at),
 painted:{...painted},feedStatus:(feed?.feeds||[]).map(r=>({agency:r.agency,status:r.status}))
});
resize();updateButtons();genSceneBuses();loadRails();loadStops();refresh();
setInterval(()=>{refresh();status();},60000);
requestAnimationFrame(tick);
})();