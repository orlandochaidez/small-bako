/* Small Bako v1.2 — native OSM street names and landmark labels.
   Browser overlay is separate from baked illustration tiles.
   Labels come from the local OSM snapshot, never from paid map APIs. */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('labelsLayer');
const ctx=canvas?.getContext('2d');
if(!ctx)return;
const toggle=document.getElementById('labelToggle');
let width=0,height=0,dpr=1,visible=true,queued=false,cachedNames=null,cachedLandmarks=[];
const landmarks=new Map([[59516616,'FOX THEATER'],[59480517,'PADRE HOTEL'],[59439713,'MARRIOTT'],[59478223,'STARS THEATER'],[59490620,'DOWNTOWNER INN']]);
function resize(){
 width=innerWidth;height=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);
 schedule();
}
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;draw();});}
function indexLabels(){
 const state=window.smallBakoTrafficState?.();if(!state?.ready)return;
 cachedLandmarks=state.buildings.filter(b=>landmarks.has(b.id));
 const named=new Map();
 for(const r of state.roads){
  if(!r.name||r.p.length<2||r.w<8)continue;
  let total=0;
  for(let i=1;i<r.p.length;i++)total+=Math.hypot(r.p[i].x-r.p[i-1].x,r.p[i].z-r.p[i-1].z);
  if(total<70)continue;
  const best=named.get(r.name);
  if(!best||total>best.length)named.set(r.name,{road:r,length:total});
 }
 cachedNames=[];
 for(const [name,{road:r,length}] of [...named.entries()].sort((a,b)=>b[1].length-a[1].length)){
  let distance=length*.5,where=null;
  for(let i=1;i<r.p.length;i++){
   const a=r.p[i-1],b=r.p[i],part=Math.hypot(b.x-a.x,b.z-a.z);
   if(distance<=part){const t=distance/part;where={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};break;}
   distance-=part;
  }
  if(where)cachedNames.push({name,where});
 }
}
function draw(){
 ctx.clearRect(0,0,width,height);
 if(!visible)return;
 const state=window.smallBakoTrafficState?.();if(!state?.ready)return;
 const {zoom,project}=state;
 if(zoom<.42)return;
 if(cachedNames===null)indexLabels();
 const boxes=[];
 function space(x,y,w,h){
  if(x-w/2<12||x+w/2>width-12||y-h/2<12||y+h/2>height-12)return false;
  for(const b of boxes)if(Math.abs(b.x-x)<(b.w+w)*.52+7&&Math.abs(b.y-y)<(b.h+h)*.52+5)return false;
  boxes.push({x,y,w,h});return true;
 }
 // Landmarks use real named OSM building centroids and always get first priority.
 ctx.textAlign='center';ctx.textBaseline='middle';
 for(const b of cachedLandmarks){
  const label=landmarks.get(b.id);if(!label)continue;
  const p=project(b.cx,b.cz,b.h+10);
  const fontSize=Math.max(10,Math.min(17,11*zoom));
  ctx.font='bold '+fontSize+'px system-ui';
  const w=Math.ceil(ctx.measureText(label).width)+18,h=fontSize+11;
  if(!space(p.x,p.y-15,w,h))continue;
  ctx.fillStyle='#fff9e8ec';ctx.strokeStyle='#5b6c5b80';ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(p.x-w/2,p.y-15-h/2,w,h,6);ctx.fill();ctx.stroke();
  ctx.fillStyle='#364b45';ctx.fillText(label,p.x,p.y-15);
 }
 // The longest OSM street for each name and label anchor are indexed once.
 for(const {name,where} of cachedNames){
  if(name.length>27&&zoom<1.3)continue;

  const p=project(where.x,where.z,0);
  const fontSize=Math.max(10,Math.min(13,10.5*zoom));
  ctx.font='600 '+fontSize+'px system-ui';
  const tw=ctx.measureText(name).width,w=tw+12,h=fontSize+7;
  if(!space(p.x,p.y,w,h))continue;
  ctx.fillStyle='#fffaf0d9';ctx.beginPath();
  ctx.roundRect(p.x-w/2,p.y-h/2,w,h,5);ctx.fill();
  ctx.fillStyle='#51625f';ctx.fillText(name,p.x,p.y+.5);
 }
}
toggle?.addEventListener('click',()=>{
 visible=!visible;toggle.textContent=visible?'🏷️ Hide labels':'🏷️ Show labels';
 toggle.setAttribute('aria-pressed',String(visible));schedule();
});
window.addEventListener('resize',resize);
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',()=>{cachedNames=null;indexLabels();schedule();});
resize();schedule();
})();