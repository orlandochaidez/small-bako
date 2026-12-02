/* Small Bako optional zoning overlay from City of Bakersfield public GIS.
 * OFF BY DEFAULT. Categories are for convenience only: ZONE/DESCRIPTION are
 * faithfully preserved; these are not official permitted-use determinations.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('zoningLayer'),ctx=canvas?.getContext('2d');
const toggle=document.getElementById('zoningToggle');
const panel=document.getElementById('zoningFilters');
const choices=document.getElementById('zoningChoices');
const allButton=document.getElementById('zoningAll');
const doneButton=document.getElementById('zoningDone');
const showFilters=document.getElementById('zoningFilterShow');
const live=document.getElementById('bakoLive');
const liveCollapse=document.getElementById('liveCollapse');
const status=document.getElementById('zoningStatus');
const info=document.getElementById('info');
if(!canvas||!ctx||!toggle||!panel||!choices||!allButton||!status||!info)return;

const ORIGIN={lat:35.3741,lon:-119.0192};
const LON=111320*Math.cos(ORIGIN.lat*Math.PI/180),LAT=111132;
const SOURCE='https://gis.bakersfieldcity.us/webmaps/rest/services/General/LandUse/MapServer/7';
const TYPES=[
 {id:'residential',label:'Residential',color:'#e7b65e'},
 {id:'commercial',label:'Commercial',color:'#75acd8'},
 {id:'industrial',label:'Industrial',color:'#d88a66'},
 {id:'mixed',label:'Mixed-use',color:'#aa84c9'},
 {id:'public',label:'Public / Civic',color:'#85b692'},
 {id:'open_space',label:'Open space',color:'#5da9a1'},
 {id:'other',label:'Other / Unknown',color:'#8f9894'}
];
const typeById=new Map(TYPES.map(x=>[x.id,x]));
const selected=new Set(TYPES.map(x=>x.id));
let enabled=false,ready=false,loading=false,error='',features=[],visible=[],queued=false,w=0,h=0,dpr=1;
let selectedZone=null;
const map=()=>window.smallBakoTrafficState?.();
const toWorld=p=>({x:(p[1]-ORIGIN.lon)*LON,z:-(p[0]-ORIGIN.lat)*LAT});
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,1.5);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);schedule();
}
function schedule(){
 if(queued)return;queued=true;
 requestAnimationFrame(()=>{queued=false;draw();});
}
function insideRing(ring,x,y){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if(((a[1]>y)!==(b[1]>y))&&
      x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
function insidePolygon(rings,x,y){
 // GeoJSON polygons can contain holes. Use even-odd crossing across all rings.
 let inside=false;
 for(const ring of rings)if(insideRing(ring,x,y))inside=!inside;
 return inside;
}
function lookup(lat,lon,filtered=false){
 if(!ready||!Number.isFinite(lat)||!Number.isFinite(lon))return null;
 for(const f of features){
  if(filtered&&!selected.has(f.category))continue;
  if(lon<f.extent[0]||lon>f.extent[2]||lat<f.extent[1]||lat>f.extent[3])continue;
  if(f.geometry.some(poly=>insidePolygon(poly.map(r=>r.map(p=>[p[1],p[0]])),lon,lat)))return f;
 }
 return null;
}
function paintFeature(f,project){
 const projected=[];
 const path=new Path2D();
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const poly of f.world){
  const rings=[];
  for(const ring of poly){
   const points=ring.map(p=>project(p.x,p.z,0));
   if(points.length<4)continue;
   const first=points[0];path.moveTo(first.x,first.y);
   for(const p of points.slice(1))path.lineTo(p.x,p.y);
   path.closePath();rings.push(points.map(p=>[p.x,p.y]));
   for(const p of points){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
  }
  if(rings.length)projected.push(rings);
 }
 if(!projected.length||maxX<-40||minX>w+40||maxY<-40||minY>h+40)return null;
 const color=typeById.get(f.category)?.color||'#8f9894';
 const focused=selectedZone?.id===f.id;
 ctx.fillStyle=color+(focused?'95':'4b');
 ctx.strokeStyle=focused?'#315d50':color+'d7';
 ctx.lineWidth=focused?2.7:1.1;
 ctx.fill(path,'evenodd');ctx.stroke(path);
 return {feature:f,projected,box:{minX,minY,maxX,maxY}};
}
function draw(){
 ctx.clearRect(0,0,w,h);visible=[];
 const state=map();
 if(!enabled||!ready||!state?.ready||state.zoom<.3||selected.size===0)return;
 ctx.save();ctx.lineJoin='round';
 for(const f of features){
  if(!selected.has(f.category))continue;
  const region=paintFeature(f,state.project);
  if(region)visible.push(region);
 }
 ctx.restore();
}
function row(label,value){
 const wrap=document.createElement('div');wrap.className='propertyRow';
 const term=document.createElement('span');term.className='propertyField';term.textContent=label;
 const val=document.createElement('strong');val.textContent=String(value);
 wrap.append(term,val);return wrap;
}
function appendFacts(f,target){
 // A measured point sample in the GIS polygon — not a parcel-wide legal opinion.
 const existing=target.querySelector('.zoningFacts');if(existing)existing.remove();
 const box=document.createElement('div');box.className='zoningFacts';
 const head=document.createElement('strong');head.textContent='🏘️ Official mapped zoning';
 box.append(head);
 if(f){
  box.append(row('Zone code',f.code));
  if(f.description)box.append(row('City GIS description',f.description));
  box.append(row('Broad display group',typeById.get(f.category)?.label||'Other / Unknown'));
  if(f.jurisdiction)box.append(row('Jurisdiction',f.jurisdiction==='COB'?'City of Bakersfield':f.jurisdiction==='KC'?'Kern County':f.jurisdiction));
  if(f.status)box.append(row('Map status',f.status));
 }else{
  const note=document.createElement('small');note.textContent='No authoritative zoning polygon covers this sampled point in the loaded snapshot.';box.append(note);
 }
 const caveat=document.createElement('small');
 caveat.textContent='Zoning is sampled at a map point; districts may cross parcel boundaries. Colors are broad browsing groups, not permitted-use or development advice. Check the current ordinance with the relevant planning agency.';
 box.append(caveat);
 const link=document.createElement('a');
 link.href=SOURCE;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Check official Bakersfield zoning GIS';
 box.append(link);target.append(box);
}
function showZone(f){
 if(!f)return false;
 selectedZone=f;info.replaceChildren();
 const heading=document.createElement('strong');heading.textContent='🏘️ '+f.code+' zoning district';
 info.append(heading);appendFacts(f,info);info.hidden=false;schedule();return true;
}
function hitTest(x,y){
 if(!enabled||!ready)return false;
 const r=visible.slice().reverse().find(v=>{
  if(x<v.box.minX||x>v.box.maxX||y<v.box.minY||y>v.box.maxY)return false;
  return v.projected.some(poly=>insidePolygon(poly,x,y));
 });
 return r?showZone(r.feature):false;
}
function refreshStatus(){
 const chosen=TYPES.filter(t=>selected.has(t.id));
 const mapped=features.filter(f=>selected.has(f.category)).length;
 if(error){status.textContent='Official zoning data unavailable. Try switching Zoning off and on.';return;}
 if(loading){status.textContent='Loading actual zoning districts from City GIS snapshot…';return;}
 if(ready)status.textContent=(enabled?mapped+' of '+features.length+' districts selected':'Zoning hidden')+
  ' · '+(chosen.length===TYPES.length?'all mapped categories':chosen.length+' categories')+
  ' · city zoning snapshot, not a permit check.';
 else status.textContent='Zoning is off by default.';
}
function updateChoices(){
 choices.replaceChildren();
 for(const type of TYPES){
  const label=document.createElement('label');label.className='zoneChoice';
  const input=document.createElement('input');input.type='checkbox';input.value=type.id;
  input.checked=selected.has(type.id);
  input.setAttribute('aria-label','Display '+type.label+' zoning');
  input.addEventListener('change',()=>{
   if(input.checked)selected.add(type.id);else selected.delete(type.id);
   updateChoices();refreshStatus();schedule();
  });
  const dot=document.createElement('span');dot.className='zoneDot';dot.style.background=type.color;
  dot.setAttribute('aria-hidden','true');
  const name=document.createElement('span');
  name.textContent=type.label+' ('+features.filter(x=>x.category===type.id).length+')';
  label.append(input,dot,name);choices.append(label);
 }
}
async function load(){
 if(ready||loading)return;
 loading=true;error='';refreshStatus();
 try{
  const res=await fetch('./data/zoning.json',{cache:'default'});
  if(!res.ok)throw Error('Zoning snapshot not published, HTTP '+res.status);
  const data=await res.json();
  if(data.source_url!==SOURCE||!Array.isArray(data.features)||data.features.length<5)
   throw Error('Invalid or unverified zoning dataset');
  const validated=[];
  for(const f of data.features){
   if(!Number.isInteger(f.id)||typeof f.code!=='string'||!typeById.has(f.category)||
      !Array.isArray(f.geometry)||!f.geometry.length)continue;
   const all=f.geometry.flat(2);
   if(!all.length||!all.every(p=>Array.isArray(p)&&p.length===2&&
      Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=35.35249&&p[0]<=35.37921&&
      p[1]>=-119.02651&&p[1]<=-119.01149))continue;
   const lat=all.map(p=>p[0]),lon=all.map(p=>p[1]);
   validated.push({...f,extent:[Math.min(...lon),Math.min(...lat),Math.max(...lon),Math.max(...lat)],
    world:f.geometry.map(poly=>poly.map(ring=>ring.map(toWorld)))});
  }
  if(validated.length<5)throw Error('Zoning geometry not usable');
  features=validated;ready=true;updateChoices();schedule();
 }catch(e){error=e.message;console.warn('Small Bako zoning:',e.message);}
 finally{loading=false;refreshStatus();}
}
function setFiltersOpen(open){
 panel.hidden=!open;
 showFilters.hidden=!enabled||open;
 showFilters.setAttribute('aria-expanded',String(open));
 toggle.setAttribute('aria-expanded',String(open));
 if(open&&innerWidth<=800&&live&&!live.classList.contains('collapsed'))liveCollapse?.click();
}
function enable(value){
 enabled=!!value;
 toggle.setAttribute('aria-pressed',String(enabled));
 toggle.textContent=enabled?'🏘️ Hide zoning':'🏘️ Zoning';
 if(!enabled)selectedZone=null;
 setFiltersOpen(enabled);
 if(enabled)load();
 refreshStatus();schedule();
}
toggle.addEventListener('click',()=>enable(!enabled));
doneButton?.addEventListener('click',()=>setFiltersOpen(false));
showFilters?.addEventListener('click',()=>setFiltersOpen(true));
// On a narrow phone, a user opening full weather chooses that over the large
// category picker. Keep the ZONING LAYER on, just fold its filters away.
if(live){
 new MutationObserver(()=>{
  if(enabled&&!panel.hidden&&innerWidth<=800&&!live.classList.contains('collapsed'))setFiltersOpen(false);
 }).observe(live,{attributes:true,attributeFilter:['class']});
}
allButton.addEventListener('click',()=>{for(const t of TYPES)selected.add(t.id);updateChoices();refreshStatus();schedule();});
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',schedule);
window.addEventListener('resize',()=>{
 if(enabled&&!panel.hidden&&innerWidth<=800&&live&&!live.classList.contains('collapsed'))setFiltersOpen(false);
 resize();
});
window.SmallBakoZoning={
 hitTest,
 lookup,
 appendForPoint:(point,target)=>{
  if(!enabled||!ready||!point||!target)return false;
  const f=lookup(point.lat,point.lon);
  appendFacts(f,target);return!!f;
 },
 appendForWorld:(x,z,target)=>{
  if(!enabled||!ready||!target)return false;
  const f=lookup(ORIGIN.lat-z/LAT,ORIGIN.lon+x/LON);
  appendFacts(f,target);return!!f;
 }
};
window.smallBakoZoningState=()=>({
 enabled,ready,loading,error,filtersOpen:!panel.hidden,total:features.length,visible:visible.length,
 selected:Array.from(selected),selectedZone:selectedZone?.code||null,
 counts:Object.fromEntries(TYPES.map(t=>[t.id,features.filter(f=>f.category===t.id).length])),
 source:SOURCE,official:true,defaultOff:true
});
updateChoices();refreshStatus();resize();
})();
