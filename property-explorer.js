/* Source-verified cadastral polygons, no owner guesses or personal data.
 * These are map graphics, not deed descriptions or legal boundary surveys.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('propertyLayer'),toggle=document.getElementById('propertyExplorerToggle');
const ctx=canvas?.getContext('2d');if(!canvas||!toggle||!ctx)return;
const info=document.getElementById('info');
const filters=document.getElementById('propertyFilters');
const candidateToggle=document.getElementById('candidateOnly');
const minAreaControl=document.getElementById('propertyMinArea');
const filterStatus=document.getElementById('propertyStatus');
const ORIGINAL={lat:35.3741,lon:-119.0192};
const LON=111320*Math.cos(ORIGINAL.lat*Math.PI/180),LAT=111132;
const official='https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1';
const search='https://www.kerncounty.com/government/departments/assessor-recorder/property/assessor-property-search';
let enabled=false,ready=false,loading=false,records=[],selected=null,visible=[],w=0,h=0,dpr=1,queued=false,error='';
let candidateOnly=false,minSqft=0,classificationReady=false,candidateCount=0;
const isCandidate=r=>r.has_mapped_building===false;
const matchesFilters=r=>(!candidateOnly||isCandidate(r))&&(!minSqft||(Number.isFinite(r.approx_sqft)&&r.approx_sqft>=minSqft));
function updateFilterStatus(){
 if(!filterStatus)return;
 if(error){filterStatus.textContent='GIS data unavailable: '+error;return;}
 if(loading){filterStatus.textContent='Loading official parcel lines…';return;}
 if(!ready){filterStatus.textContent='Turn on Property Explorer to load public GIS parcels.';return;}
 const count=records.filter(matchesFilters).length;
 filterStatus.textContent=classificationReady
  ? count.toLocaleString('en-US')+' displayed · '+candidateCount.toLocaleString('en-US')+' possible unbuilt lots in '+records.length.toLocaleString('en-US')+' APNs'
  : records.length.toLocaleString('en-US')+' building-linked parcels · expanded GIS snapshot pending';
}
const world=coord=>({x:(coord[1]-ORIGINAL.lon)*LON,z:-(coord[0]-ORIGINAL.lat)*LAT});
const state=()=>window.smallBakoTrafficState?.();
function resize(){w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.setTransform(dpr,0,0,dpr,0,0);schedule();}
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;draw();});}
function polyPath(pts){
 const s=state();if(!s?.ready)return null;
 const projected=pts.map(p=>s.project(p.x,p.z,0));
 if(!projected.length)return null;
 const xs=projected.map(p=>p.x),ys=projected.map(p=>p.y);
 const box={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
 if(box.right<0||box.left>w||box.bottom<0||box.top>h)return null;
 const path=new Path2D();path.moveTo(projected[0].x,projected[0].y);
 for(const p of projected.slice(1))path.lineTo(p.x,p.y);
 path.closePath();return {path,box};
}
function draw(){
 ctx.clearRect(0,0,w,h);visible=[];
 const map=state();if(!enabled||!ready||!map?.ready||map.zoom<.44)return;
 ctx.save();
 const zoom=map.zoom;
 ctx.lineJoin='round';ctx.lineWidth=Math.max(.85,Math.min(2.2,zoom*1.15));
 for(const r of records){
  if(!matchesFilters(r))continue;
  const region=polyPath(r.p);if(!region)continue;
  const focus=selected?.apn===r.apn;
  const watched=!!window.SmallBakoWatchlist?.has(r.apn);
  ctx.fillStyle=focus?'#f1bf5e61':watched?'#9285d647':isCandidate(r)?'#e8b45958':'#4d9d8830';
  ctx.strokeStyle=focus?'#de8753':watched?'#7767ae':isCandidate(r)?'#b67b29':'#4f8d7b';
  ctx.lineWidth=focus?3:Math.max(.85,Math.min(2.1,zoom*1.1));
  ctx.fill(region.path);ctx.stroke(region.path);
  visible.push({...r,...region});
 }
 ctx.restore();
}
function label(node,value){
 const row=document.createElement('div');
 row.className='propertyRow';
 const k=document.createElement('span');k.className='propertyField';k.textContent=node;
 const v=document.createElement('strong');v.textContent=value;
 row.append(k,v);return row;
}
function makeLink(text,url){
 const a=document.createElement('a');a.textContent=text;a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function inspect(record){
 if(!record)return;
 window.SmallBakoWatchlist?.close();
 selected=record;schedule();
 info.replaceChildren();
 const head=document.createElement('strong');head.textContent='🏠 Kern parcel '+record.apn;
 const facts=document.createElement('div');facts.className='explorerFacts';
 facts.append(label('Parcel APN',record.apn));
 if(record.address)facts.append(label('Mapped site address',record.address));
 if(Number.isFinite(record.approx_sqft))facts.append(label('Approx. parcel area',new Intl.NumberFormat('en-US').format(record.approx_sqft)+' sq ft'));
 if(classificationReady)facts.append(label('Mapped building footprint',isCandidate(record)?'Not detected — research candidate':'Detected in mapped sources'));
 const note=document.createElement('small');
 note.textContent='City GIS outline, visually simplified. No mapped building is NOT proof that land is vacant, buildable, or accessible. Mapped footprints can be incomplete or outdated. Owner names are NOT available in the public layer; lot area is approximate, not a survey.';
 facts.append(note,makeLink('Kern County property search',search),makeLink('Official Bakersfield parcel GIS',official));
 const btn=document.createElement('button');btn.type='button';btn.textContent='Copy APN';btn.style.marginTop='8px';
 btn.addEventListener('click',()=>{
  navigator.clipboard?.writeText(record.apn).then(()=>btn.textContent='APN copied',()=>btn.textContent=record.apn);
 });
 facts.append(btn);
 window.SmallBakoWatchlist?.appendSaveButton(record,facts);
 // When the optional zoning filter is enabled, look up the actual City GIS
 // district at a representative point in the parcel outline. This is a point
 // sample, NOT a claim that the whole tax lot shares one zoning designation.
 const outline=record.geometry||[];
 const vertices=outline.length>1?outline.slice(0,-1):outline;
 if(vertices.length){
  const mean=vertices.reduce((sum,p)=>({lat:sum.lat+p[0],lon:sum.lon+p[1]}),{lat:0,lon:0});
  window.SmallBakoZoning?.appendForPoint({lat:mean.lat/vertices.length,lon:mean.lon/vertices.length},facts);
 }
 info.append(head,facts);info.hidden=false;
}
function hitTest(x,y){
 if(!enabled||!ready)return false;
 const p=visible.slice().reverse().find(r=>x>=r.box.left&&x<=r.box.right&&y>=r.box.top&&y<=r.box.bottom&&ctx.isPointInPath(r.path,x,y));
 if(!p)return false;
 inspect(p);return true;
}
async function load(){
 if(loading||ready)return;
 loading=true;error='';updateFilterStatus();
 try{
  const response=await fetch('./data/property-outlines.json',{cache:'default'});
  if(!response.ok)throw Error('Official parcel shapes not published yet (HTTP '+response.status+')');
  const data=await response.json();
  if(!Array.isArray(data.parcels)||data.parcels.length<350||
     !String(data.source_url).startsWith('https://gis.bakersfieldcity.us/'))throw Error('Invalid cadastral source data');
  records=data.parcels.filter(r=>/^\d{8}$/.test(r.apn)&&Array.isArray(r.geometry)&&r.geometry.length>=4)
   .map(r=>({...r,p:r.geometry.map(world)}));
  if(records.length<350)throw Error('Too few valid official cadastral features');
  classificationReady=data.classification_complete===true&&records.every(r=>typeof r.has_mapped_building==='boolean');
  candidateCount=classificationReady?records.filter(isCandidate).length:0;
  if(candidateToggle)candidateToggle.disabled=!classificationReady;
  ready=true;updateFilterStatus();schedule();
  window.dispatchEvent(new Event('small-bako-parcels-ready'));
 }catch(e){error=e.message;console.warn('Property Explorer:',error);}
 finally{loading=false;updateFilterStatus();}
}
function setEnabled(value){
 enabled=!!value;
 toggle.setAttribute('aria-pressed',String(enabled));
 toggle.textContent=enabled?'🏠 Hide parcels':'🏠 Property Explorer';
 if(filters)filters.hidden=!enabled;
 if(enabled)load();else selected=null;
 updateFilterStatus();schedule();
}
function onFilterChange(){
 if(!classificationReady&&candidateToggle){candidateToggle.checked=false;candidateOnly=false;}
 else candidateOnly=!!candidateToggle?.checked;
 minSqft=Math.max(0,Number(minAreaControl?.value)||0);
 if(selected&&!matchesFilters(selected)){selected=null;info.hidden=true;}
 updateFilterStatus();schedule();
}
candidateToggle?.addEventListener('change',onFilterChange);
minAreaControl?.addEventListener('change',onFilterChange);
toggle.addEventListener('click',()=>setEnabled(!enabled));
window.addEventListener('resize',resize);
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',schedule);
window.addEventListener('small-bako-watchlist-changed',schedule);
window.SmallBakoPropertyExplorer={hitTest,showApn:apn=>{const record=records.find(x=>x.apn===apn);if(record)inspect(record);return!!record;}};
window.smallBakoPropertyState=()=>({
 enabled,ready,loading,error,parcelCount:records.length,visible:visible.length,
 classificationReady,candidateCount,candidateOnly,minSqft,matchingCount:records.filter(matchesFilters).length,
 selectedApn:selected?.apn||null,ownerData:false,source:official
});
resize();
})();
