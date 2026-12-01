/* Small Bako observed aircraft layer.
 * Aircraft locations are from community receiver snapshots, NEVER invented.
 * The Github-backed feed updates about every 5 min when Actions is on time.
 * Map plane motion is extrapolated for at most 60s after observation.
 * After that, static symbols are explicitly labelled delayed; no fake live motion.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('aircraftLayer');
const radar=document.getElementById('aircraftRadar');
if(!canvas||!radar)return;
const ctx=canvas.getContext('2d'),radarCtx=radar.getContext('2d');
if(!ctx||!radarCtx)return;
const status=document.getElementById('aircraftStatus');
const summary=document.getElementById('aircraftCount');
const details=document.getElementById('aircraftDetail');
const list=document.getElementById('aircraftList');
const toggle=document.getElementById('aircraftToggle');
const srcLink=document.getElementById('aircraftSource');
const url='https://raw.githubusercontent.com/orlandochaidez/small-bako/aircraft-feed/data/live-aircraft.json';
const lat0=35.3733,lon0=-119.0187,latScale=111132,lonScale=111320*Math.cos(lat0*Math.PI/180);
const RAD_NM=35,NM_METERS=1852;
const fix=(x,places=0)=>Number.isFinite(x)?x.toFixed(places):'—';
let enabled=true, snapshot=null, observed=0,received=0,aircraft=[],selected=null;
let w=0,h=0,dpr=1,raf=0,lastPaint=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);
 redraw();
}
function distanceNm(a){
 const x=(a.lon-lon0)*lonScale,z=(a.lat-lat0)*latScale;
 return Math.hypot(x,z)/NM_METERS;
}
function ageSeconds(a){return Math.max(0,Date.now()/1000-observed+(a.seen_seconds||0));}
function position(a){
 // Project a broadcast ground track for a short distance only. No dead
 // reckoning across GitHub's five-minute refresh interval.
 let lat=a.lat,lon=a.lon;
 const delta=ageSeconds(a);
 if(!reduced.matches&&delta<=60&&Number.isFinite(a.heading)&&Number.isFinite(a.speed_kt)&&a.speed_kt>0&&a.speed_kt<650){
  const meters=(a.speed_kt*NM_METERS/3600)*delta;
  const bearing=a.heading*Math.PI/180;
  lat+=Math.cos(bearing)*meters/latScale;
  lon+=Math.sin(bearing)*meters/lonScale;
 }
 return {lat,lon};
}
function drawPlane(c,x,y,size,angle,active=false){
 c.save();c.translate(x,y);c.rotate(angle);
 c.shadowColor='#203d4d66';c.shadowBlur=active?8:4;
 c.fillStyle=active?'#e7a24d':'#f5f2e8';c.strokeStyle=active?'#774d25':'#3f7382';
 c.lineWidth=active?2:1.4;
 c.beginPath();
 c.moveTo(0,-size*.72);c.lineTo(size*.15,-size*.15);
 c.lineTo(size*.59,size*.19);c.lineTo(size*.56,size*.35);
 c.lineTo(size*.10,size*.17);c.lineTo(size*.1,size*.49);
 c.lineTo(size*.25,size*.61);c.lineTo(size*.22,size*.72);
 c.lineTo(0,size*.59);c.lineTo(-size*.22,size*.72);
 c.lineTo(-size*.25,size*.61);c.lineTo(-size*.1,size*.49);
 c.lineTo(-size*.1,size*.17);c.lineTo(-size*.56,size*.35);
 c.lineTo(-size*.59,size*.19);c.lineTo(-size*.15,-size*.15);
 c.closePath();c.fill();c.shadowBlur=0;c.stroke();c.restore();
}
function makeInfo(a){
 selected=a.hex;
 const fields=[(a.flight||a.registration||a.hex).trim(),
  a.type?'Type '+a.type:'',
  a.registration?'Registration '+a.registration:'',
  a.ground?'On ground':Number.isFinite(a.altitude_ft)?a.altitude_ft.toLocaleString()+' ft':'Altitude unavailable',
  Number.isFinite(a.speed_kt)?fix(a.speed_kt)+' kt':'',
  Number.isFinite(a.heading)?'Heading '+Math.round(a.heading)+'°':'',
  'Last position '+Math.round(ageSeconds(a))+'s ago',
  'Distance from downtown '+fix(distanceNm(a),1)+' NM'];
 details.textContent=fields.filter(Boolean).join(' · ');
 details.hidden=false;redraw();
}
function renderPanel(){
 if(!status||!summary)return;
 if(!enabled){
  status.textContent='Aircraft hidden';summary.textContent='';radar.hidden=true;list.replaceChildren();return;
 }
 radar.hidden=false;
 if(!snapshot){
  status.textContent='Awaiting aircraft feed · refreshing when available';
  summary.textContent='No verified positions loaded';return;
 }
 const age=(Date.now()-observed*1000)/60000;
 const old=age>20;
 if(old){
  status.textContent='Aircraft data outdated · last update '+Math.round(age)+' min ago';
  summary.textContent='No current aircraft shown';
  list.replaceChildren();details.hidden=true;return;
 }
 const near=aircraft.filter(a=>distanceNm(a)<=RAD_NM);
 const over=near.filter(a=>a.lat>=35.3525&&a.lat<=35.3792&&a.lon>=-119.0265&&a.lon<=-119.0115);
 status.textContent='Observation '+Math.max(0,Math.floor(age))+' min ago · refresh approximately every 5 min';
 summary.textContent=near.length+' nearby ('+RAD_NM+' NM) · '+over.length+' above mapped corridor';
 list.replaceChildren();
 const nearest=near.sort((a,b)=>distanceNm(a)-distanceNm(b)).slice(0,5);
 for(const a of nearest){
  const b=document.createElement('button');
  b.type='button';b.className='aircraftRow';
  b.textContent='✈ '+(a.flight||a.registration||a.hex)+' · '+fix(distanceNm(a),1)+' NM'+(a.altitude_ft!=null?' · '+a.altitude_ft.toLocaleString()+' ft':'');
  b.title='Inspect reported aircraft details';
  b.addEventListener('click',()=>makeInfo(a));list.append(b);
 }
 if(!nearest.length){
  const msg=document.createElement('span');
  msg.textContent='No nearby aircraft reported in this snapshot.';
  list.append(msg);
 }
 if(srcLink){srcLink.href=snapshot.source_url||'https://www.adsb.lol/';srcLink.textContent=snapshot.source+' contributors · ODbL';}
 if(selected){
  const hit=near.find(a=>a.hex===selected);
  if(hit)makeInfo(hit);else details.hidden=true;
 }
}
function drawRadar(){
 const c=radarCtx,width=radar.width,height=radar.height;
 c.clearRect(0,0,width,height);
 c.save();c.translate(width/2,height/2);
 const R=Math.min(width,height)*.44;
 c.fillStyle='#e9f1e8';c.strokeStyle='#94afa4';c.lineWidth=1.2;
 c.beginPath();c.arc(0,0,R,0,Math.PI*2);c.fill();c.stroke();
 c.strokeStyle='#a8c7bb';c.lineWidth=.85;c.setLineDash([4,4]);
 for(const k of [.33,.66]){c.beginPath();c.arc(0,0,R*k,0,Math.PI*2);c.stroke();}
 c.setLineDash([]);c.beginPath();c.moveTo(-R,0);c.lineTo(R,0);c.moveTo(0,-R);c.lineTo(0,R);c.stroke();
 c.font='bold 10px system-ui';c.textAlign='center';c.fillStyle='#446d63';c.fillText('N',0,-R-5);
 c.fillStyle='#a97355';c.beginPath();c.arc(0,0,3,0,Math.PI*2);c.fill();
 if(enabled&&snapshot&&Date.now()-observed*1000<1200000){
  for(const a of aircraft){
   const p=position(a);
   const x=(p.lon-lon0)*lonScale/NM_METERS/RAD_NM*R;
   const y=-(p.lat-lat0)*latScale/NM_METERS/RAD_NM*R;
   if(x*x+y*y>R*R)continue;
   drawPlane(c,x,y,6,Number.isFinite(a.heading)?a.heading*Math.PI/180:0,a.hex===selected);
  }
 }
 c.restore();
}
function redraw(){
 if(!ctx)return;
 ctx.clearRect(0,0,w,h);
 if(!enabled||!snapshot||Date.now()-observed*1000>1200000){drawRadar();return;}
 const view=window.smallBakoTrafficState?.();
 if(!view?.ready){drawRadar();return;}
 for(const a of aircraft){
  const p=position(a);
  const worldX=(p.lon+119.0192)*111320*Math.cos(35.3741*Math.PI/180);
  const worldZ=-(p.lat-35.3741)*111132;
  const point=view.project(worldX,worldZ,0);
  if(point.x<-55||point.x>w+55||point.y<-55||point.y>h+55)continue;
  const size=clamp(view.zoom*10+8,11,25);
  drawPlane(ctx,point.x,point.y,size,
    // Map projection rotates true north; derive the icon heading from projected
    // north/east basis, not directly from lat/lon degrees.
    (()=>{
      const bearing=(a.heading||0)*Math.PI/180;
      const east=Math.sin(bearing),north=Math.cos(bearing);
      const forward=view.project(worldX+east*20,worldZ-north*20,0);
      return Math.atan2(forward.x-point.x,point.y-forward.y);
    })(),a.hex===selected);
  if(view.zoom>.95){
   ctx.font='bold 10px system-ui';ctx.textAlign='center';
   ctx.fillStyle='#fff9e9ec';ctx.fillRect(point.x-29,point.y+size*.62,58,14);
   ctx.fillStyle='#285b57';ctx.fillText((a.flight||a.registration||a.hex).slice(0,10),point.x,point.y+size*.62+10);
  }
 }
 drawRadar();
}
async function refresh(){
 if(document.hidden||!enabled)return;
 const requestUrl=url+'?min='+Math.floor(Date.now()/60000);
 try{
  const response=await fetch(requestUrl,{cache:'no-store'});
  if(!response.ok)throw Error('Aircraft snapshot HTTP '+response.status);
  const result=await response.json();
  if(!Array.isArray(result.aircraft)||!result.observed_at||!['adsb.lol','adsb.fi'].includes(result.source))throw Error('Invalid feed format');
  const seconds=Date.parse(result.observed_at)/1000;
  if(!Number.isFinite(seconds)||seconds>Date.now()/1000+120)throw Error('Invalid observation time');
  const validated=result.aircraft.filter(a=>a&&typeof a.hex==='string'&&Number.isFinite(a.lat)&&Number.isFinite(a.lon)&&Math.abs(a.lat)<90&&Math.abs(a.lon)<=180);
  snapshot=result;observed=seconds;received=Date.now();aircraft=validated;
  renderPanel();redraw();
 }catch(error){
  if(!snapshot){status.textContent='Aircraft feed unavailable · retrying';summary.textContent='No verified aircraft available';}
  else {status.textContent='Unable to refresh aircraft feed · last observations retained';}
  console.warn('Small Bako aircraft data:',error.message);
 }
}
let last=0;
function loop(now){
 raf=requestAnimationFrame(loop);
 if(document.hidden)return;
 if(now-last<100)return;
 last=now;
 redraw();
}
toggle?.addEventListener('click',()=>{
 enabled=!enabled;
 toggle.textContent=enabled?'✈️ Hide aircraft':'✈️ Show aircraft';
 toggle.setAttribute('aria-pressed',String(enabled));
 if(enabled)refresh();else{details.hidden=true;renderPanel();redraw();}
});
window.addEventListener('resize',resize);
window.addEventListener('small-bako-roads-ready',redraw);
window.addEventListener('small-bako-view-changed',redraw);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
resize();renderPanel();refresh();
setInterval(()=>{refresh();renderPanel();},60000);
requestAnimationFrame(loop);
})();