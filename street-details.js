/* Small Bako source-backed OSM street furniture.
 * The static fixture coordinates are REAL mapped OSM features; renderings of
 * traffic lights, zebra paint, tree canopies, footpaths and lots are simplified
 * miniature art, not verified dimensions or real-time light signals.
 * Separate transparent canvas means NO rebake of the 70 WebP map tiles.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('streetDetailLayer');
const toggle=document.getElementById('streetDetailToggle');
if(!canvas||!toggle)return;
const ctx=canvas.getContext('2d');
if(!ctx)return;
const ORIGIN={lat:35.3741,lon:-119.0192};
const LON=111320*Math.cos(ORIGIN.lat*Math.PI/180),LAT=111132;
const tw=p=>({x:(p.lon-ORIGIN.lon)*LON,z:-(p.lat-ORIGIN.lat)*LAT});
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&
 p.lat>=35.3525&&p.lat<=35.3792&&p.lon>=-119.0265&&p.lon<=-119.0115;
let enabled=true,ready=false,w=0,h=0,ratio=1,queued=false;
let points=[],paths=[],parking=[],counts={},visible={};
function resize(){
 w=innerWidth;h=innerHeight;ratio=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(ratio,0,0,ratio,0,0);schedule();
}
function schedule(){
 if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;draw();});
}
function state(){return window.smallBakoTrafficState?.();}
function project(x,z,y=0){return state().project(x,z,y);}
function inView(p,margin=24){return p.x>=-margin&&p.x<=w+margin&&p.y>=-margin&&p.y<=h+margin;}
function stroke(a,b,color,width){
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();
}
function roadNear(p,roads){
 let best=null,distance=Infinity;
 // Only the paths in a ~35m world radius matter; otherwise don't draw an
 // invented road-aligned crossing where OSM didn't map a street.
 for(const r of roads||[]){
  const path=r.p||[];
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,mag=dx*dx+dz*dz;
   if(mag<.01)continue;
   const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/mag));
   const dist=Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);
   if(dist<distance){distance=dist;best={width:r.w,dx,dz,distance:dist};}
  }
 }
 return best&&distance<35?best:null;
}
function polygon(list,zoom){
 if(list.length<3)return false;
 const coords=list.map(q=>project(q.x,q.z));
 if(!coords.some(p=>inView(p,65)))return false;
 ctx.beginPath();ctx.moveTo(coords[0].x,coords[0].y);
 for(const p of coords.slice(1))ctx.lineTo(p.x,p.y);
 ctx.closePath();ctx.fillStyle='#b6b7a244';ctx.strokeStyle='#f3ead2ab';
 ctx.lineWidth=Math.max(1,zoom*1.4);ctx.fill();ctx.stroke();return true;
}
function line(path,zoom,kind){
 if(path.length<2)return false;
 const coords=path.map(p=>project(p.x,p.z));
 if(!coords.some(p=>inView(p,50)))return false;
 ctx.beginPath();ctx.moveTo(coords[0].x,coords[0].y);
 for(const p of coords.slice(1))ctx.lineTo(p.x,p.y);
 const crossing=kind==='crossing_path';
 ctx.lineWidth=Math.min(9,Math.max(1.2,zoom*(crossing?2.6:kind==='sidewalk'?3.5:2.2)));
 ctx.lineCap='round';ctx.lineJoin='round';
 ctx.strokeStyle=crossing?'#fff2cc':kind==='sidewalk'?'#e6d9be':'#bcae86';
 ctx.setLineDash(crossing?[Math.max(2,3*zoom),Math.max(2,3*zoom)]:[]);
 ctx.stroke();ctx.setLineDash([]);return true;
}
function crossing(p,s,zoom,roads){
 const road=roadNear(p,roads);
 if(!road)return;
 const magnitude=Math.hypot(road.dx,road.dz);
 const tx=road.dx/magnitude,tz=road.dz/magnitude;
 const nx=-tz,nz=tx;
 const width=Math.min(15,Math.max(5,road.width));
 ctx.save();
 for(let i=-2;i<=2;i++){
  const x=p.x+tx*i*1.75,z=p.z+tz*i*1.75;
  const a=project(x-nx*width*.49,z-nz*width*.49);
  const b=project(x+nx*width*.49,z+nz*width*.49);
  stroke(a,b,'#fffaf1ef',Math.min(4,Math.max(1,zoom*1.85)));
 }
 ctx.restore();
}
function signal(p,s,zoom){
 // Static recognizable signal icon, never a claim of current green/red phase.
 const size=Math.min(1.9,Math.max(.8,zoom));
 ctx.save();ctx.fillStyle='#435953';ctx.strokeStyle='#d1dccb';
 ctx.lineWidth=.9;ctx.beginPath();
 ctx.roundRect(s.x+4*size,s.y-13*size,7*size,17*size,2*size);ctx.fill();ctx.stroke();
 for(const [i,color] of ['#c85b4e','#e8c26a','#6da777'].entries()){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(s.x+7.5*size,s.y+(-9+i*5)*size,1.7*size,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
}
function tree(p,s,zoom,id){
 const scale=Math.min(1.6,Math.max(.6,zoom));
 ctx.save();
 ctx.fillStyle='#4e765b38';ctx.beginPath();ctx.ellipse(s.x+2*scale,s.y+2*scale,7*scale,4*scale,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=['#679b71','#578b70','#7ca77a'][Math.abs(id)%3];
 ctx.strokeStyle='#48715b';ctx.lineWidth=.7;
 ctx.beginPath();ctx.arc(s.x,s.y-3*scale,4.8*scale,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.fillStyle='#a2c398';ctx.beginPath();ctx.arc(s.x-1.5*scale,s.y-5*scale,1.5*scale,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
function entrance(s,zoom){
 const r=Math.min(4,Math.max(1.7,zoom*2));
 ctx.save();ctx.fillStyle='#be906d';ctx.strokeStyle='#fff3df';
 ctx.lineWidth=1;ctx.fillRect(s.x-r,s.y-r,r*2,r*2);ctx.strokeRect(s.x-r,s.y-r,r*2,r*2);ctx.restore();
}
function stop(s,zoom){
 const size=Math.min(1.55,Math.max(.8,zoom));
 ctx.save();ctx.strokeStyle='#f6e8d3';ctx.lineWidth=1.4*size;
 ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x,s.y-10*size);ctx.stroke();
 ctx.fillStyle='#a95f58';ctx.beginPath();ctx.arc(s.x,s.y-11*size,4*size,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#fff';ctx.font='bold '+6*size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText('S',s.x,s.y-11*size);ctx.restore();
}
function draw(){
 ctx.clearRect(0,0,w,h);
 const map=state();visible={signal:0,crossing:0,tree:0,entrance:0,stop:0,paths:0,parking:0};
 if(!ready||!enabled||!map?.ready||map.zoom<.52)return;
 const zoom=map.zoom;
 if(zoom>=.75){
  for(const lot of parking){
   if(visible.parking>=90)break;
   if(polygon(lot.p,zoom))visible.parking++;
  }
  for(const path of paths){
   if(visible.paths>=380)break;
   if(line(path.p,zoom,path.kind))visible.paths++;
  }
 }
 if(zoom<.65)return;
 const roads=zoom>=1.05?map.roads:[];
 let total=0;
 for(const point of points){
  if(total>=500)break;
  const s=project(point.x,point.z);
  if(!inView(s,35))continue;
  if(point.kind==='crossing'&&zoom>=1.05)crossing(point,s,zoom,roads);
  else if(point.kind==='signal')signal(point,s,zoom);
  else if(point.kind==='tree'&&zoom>=.95)tree(point,s,zoom,point.id);
  else if(point.kind==='entrance'&&zoom>=1.6)entrance(s,zoom);
  else if(point.kind==='stop'&&zoom>=1.1)stop(s,zoom);
  else continue;
  visible[point.kind]++;total++;
 }
}
async function load(){
 try{
  const response=await fetch('./data/street-details.json',{cache:'default'});
  if(!response.ok)throw Error('Mapped street details HTTP '+response.status);
  const data=await response.json();
  if(data.source!=='OpenStreetMap contributors'||!Array.isArray(data.points)||!Array.isArray(data.paths))
   throw Error('Invalid OSM street-detail snapshot');
  points=data.points.filter(p=>valid(p)&&['signal','crossing','stop','tree','entrance'].includes(p.kind)).map(p=>({...p,...tw(p)}));
  paths=data.paths.filter(x=>Array.isArray(x.geometry)&&x.geometry.length>=2).map(item=>({
   id:item.id,kind:item.kind,p:item.geometry.map(([lat,lon])=>tw({lat,lon}))
  }));
  parking=(data.parking||[]).filter(x=>Array.isArray(x.geometry)&&x.geometry.length>=3).map(item=>({
   id:item.id,p:item.geometry.map(([lat,lon])=>tw({lat,lon}))
  }));
  counts=data.counts||{};ready=true;schedule();
  toggle.title='Source-mapped OSM features: '+Object.entries(counts).map(([k,v])=>k+' '+v).join(', ')+
   '. All signal colors and stripe widths are illustrative, not live signal phases.';
 }catch(error){
  console.warn('Small Bako OSM street fixtures:',error.message);
  toggle.title='Mapped street details unavailable. No guessed crossing or signal locations shown.';
 }
}
toggle.addEventListener('click',()=>{
 enabled=!enabled;
 toggle.setAttribute('aria-pressed',String(enabled));
 toggle.textContent=enabled?'🚦 Hide street details':'🚦 Show street details';
 schedule();
});
window.smallBakoStreetDetailState=()=>({
 ready,enabled,counts:{...counts},totalPoints:points.length,
 paths:paths.length,parking:parking.length,visible:{...visible},
 realPositionsOnly:true,signalPhasesLive:false
});
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',schedule);
window.addEventListener('resize',resize);
resize();load();
})();
