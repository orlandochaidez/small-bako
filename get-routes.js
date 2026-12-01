/* Real Golden Empire Transit published GTFS route shapes.
 * Independent of simulated buses and sometimes-stale live GPS observations.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('getRoutesLayer'),ctx=canvas?.getContext('2d');
const toggle=document.getElementById('getRoutesToggle');
const select=document.getElementById('getRouteSelect');
const status=document.getElementById('getRouteStatus');
if(!canvas||!ctx||!toggle||!select||!status)return;
const origin={lat:35.3741,lon:-119.0192};
const LON=111320*Math.cos(origin.lat*Math.PI/180),LAT=111132;
const toWorld=p=>({x:(p[1]-origin.lon)*LON,z:-(p[0]-origin.lat)*LAT});
let enabled=false,ready=false,loading=false,routes=[],selected='all',w=0,h=0,dpr=1,queued=false,visible=0,error='';
function state(){return window.smallBakoTrafficState?.();}
function resize(){w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,1.5);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);schedule();}
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;draw();});}
function draw(){
 ctx.clearRect(0,0,w,h);visible=0;
 const map=state();if(!enabled||!ready||!map?.ready||map.zoom<.25)return;
 const zoom=map.zoom;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(const r of routes){
  if(selected!=='all'&&selected!==r.id)continue;
  for(const part of r.worldSegments){
   if(part.length<2)continue;
   const screen=part.map(p=>map.project(p.x,p.z,0));
   if(!screen.some(p=>p.x>=-60&&p.x<w+60&&p.y>=-60&&p.y<h+60))continue;
   ctx.beginPath();ctx.moveTo(screen[0].x,screen[0].y);
   for(const p of screen.slice(1))ctx.lineTo(p.x,p.y);
   // A dark halo preserves route colors against pale road/building artwork.
   ctx.strokeStyle='#fdf8ecda';ctx.lineWidth=Math.min(8,Math.max(3.4,zoom*4.5));ctx.stroke();
   ctx.strokeStyle=r.color;ctx.lineWidth=Math.min(5.6,Math.max(2.5,zoom*3.2));ctx.stroke();
   visible++;
  }
 }
 ctx.restore();
}
function populate(){
 select.replaceChildren();
 const all=document.createElement('option');all.value='all';all.textContent='All '+routes.length+' GET routes';select.append(all);
 for(const route of routes){
  const option=document.createElement('option');option.value=route.id;
  option.textContent=(route.short_name||route.id)+' · '+route.long_name;
  select.append(option);
 }
 select.value=selected;
 status.textContent=routes.length+' published GET route lines · static schedules, not live GPS.';
}
async function load(){
 if(ready||loading)return;
 loading=true;error='';status.textContent='Loading published GET routes…';
 try{
  const response=await fetch('./data/get-route-shapes.json',{cache:'default'});
  if(!response.ok)throw Error('GET route shape data not published (HTTP '+response.status+')');
  const raw=await response.json();
  if(!Array.isArray(raw.routes)||raw.routes.length<2||
     !String(raw.source).includes('Golden Empire Transit'))throw Error('Invalid agency route data');
  routes=raw.routes.filter(r=>r.id&&Array.isArray(r.segments)&&/^#[\da-fA-F]{6}$/.test(r.color))
   .map(r=>({...r,worldSegments:r.segments.map(part=>part.map(toWorld))}));
  ready=true;populate();schedule();
 }catch(e){
  error=e.message;status.textContent='Official GET route lines unavailable; no guessed paths shown.';
  console.warn('GET route lines:',e.message);
 }finally{loading=false;}
}
function setEnabled(value){
 enabled=!!value;toggle.setAttribute('aria-pressed',String(enabled));
 toggle.textContent=enabled?'🚌 Hide GET routes':'🚌 GET routes';
 status.textContent=enabled?'Loading published GET routes…':'Turn on GET routes to see agency route line geometry.';
 if(enabled)load();schedule();
}
toggle.addEventListener('click',()=>setEnabled(!enabled));
select.addEventListener('change',()=>{selected=select.value;schedule();});
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',schedule);
window.addEventListener('resize',resize);
window.smallBakoGetRoutesState=()=>({
 enabled,ready,loading,error,totalRoutes:routes.length,chosen:selected,
 routes:routes.map(r=>({id:r.id,short_name:r.short_name,segments:r.worldSegments.length,color:r.color})),
 drawnSections:visible,source:'GET published GTFS shapes.txt',live:false
});
resize();
})();
