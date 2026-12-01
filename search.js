/* Small Bako unified mapped-place search.
 * Searches ONLY the downtown-to-Brundage illustrated corridor. Entries come
 * from real OSM roads/building names, credited OSM/Overture businesses, and
 * official city GIS-assigned Kern APNs (lazily loaded for numeric searches).
 * Not a geocoder for addresses outside the mapped footprint.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const input=document.getElementById('mapSearch');
const results=document.getElementById('searchResults');
const status=document.getElementById('searchStatus');
const close=document.getElementById('searchClear');
const widget=document.getElementById('searchWidget');
const pin=document.getElementById('searchPin');
if(!input||!results||!status||!close||!widget||!pin)return;
const ORIGIN={lat:35.3741,lon:-119.0192};
const LON=111320*Math.cos(ORIGIN.lat*Math.PI/180),LAT=111132;
let items=[],base=[],places=[],apns=[],mapReady=false,placeReady=false,parcelReady=false,apnPromise=null;
let shown=[],active=-1,selected=null,term='',lastResultCount=0;
const safe=s=>String(s??'').trim();
const normalize=s=>safe(s).toLocaleLowerCase().replace(/\s+/g,' ');
const compact=s=>normalize(s).replace(/[^a-z0-9]/g,'');
const loc=(x,z)=>({lat:ORIGIN.lat-z/LAT,lon:ORIGIN.lon+x/LON});
const world=p=>({x:(p.lon-ORIGIN.lon)*LON,z:-(p.lat-ORIGIN.lat)*LAT});
const inside=p=>p&&p.lat>=35.3525&&p.lat<=35.3792&&p.lon>=-119.0265&&p.lon<=-119.0115;
const ICON={business:'🏪',road:'🛣️',building:'🏙️',parcel:'🏠'};
function centerOfRoad(r){
 const points=r.p||[];if(points.length<2)return null;
 let length=0;
 for(let j=1;j<points.length;j++)length+=Math.hypot(points[j].x-points[j-1].x,points[j].z-points[j-1].z);
 if(length<8)return null;
 let remaining=length/2;
 for(let j=1;j<points.length;j++){
  const a=points[j-1],b=points[j],step=Math.hypot(b.x-a.x,b.z-a.z);
  if(remaining<=step){
   const t=step?remaining/step:0;
   return {length,...loc(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)};
  }remaining-=step;
 }
 return {length,...loc(points[0].x,points[0].z)};
}
function indexMap(){
 const state=window.smallBakoTrafficState?.();
 if(!state?.ready)return;
 const dedup=new Map(),named=[];
 for(const road of state.roads||[]){
  if(!road.name)continue;
  const p=centerOfRoad(road);if(!p||!inside(p))continue;
  const key=compact(road.name);
  if(!dedup.has(key)||p.length>dedup.get(key).weight)
   dedup.set(key,{id:'road:'+key,name:road.name,kind:'road',type:'OSM street',lat:p.lat,lon:p.lon,weight:p.length});
 }
 named.push(...dedup.values());
 for(const b of state.buildings||[]){
  if(!b.name||b.name==='Mapped building'||b.name.length<3)continue;
  const p=loc(b.cx,b.cz);if(!inside(p))continue;
  named.push({id:'building:'+b.id,buildingId:b.id,name:b.name,
   kind:'building',type:b.source==='bakersfield_city_gis'?'City GIS facility/building':'OSM mapped building',
   lat:p.lat,lon:p.lon});
 }
 base=named;mapReady=true;combine();
}
async function loadPlaces(){
 try{
  const res=await fetch('./data/businesses.json');
  if(!res.ok)throw Error('Mapped businesses unavailable');
  const json=await res.json();
  places=(json.places||[]).filter(p=>p&&inside(p)&&typeof p.name==='string')
   .map(p=>({id:'place:'+(p.source==='overture'?p.overture_id:p.osm_type+'/'+p.osm_id),
    name:p.name,kind:'business',type:p.category+' · '+(p.address||'mapped place'),
    lat:p.lat,lon:p.lon,address:safe(p.address),data:p}));
  placeReady=true;combine();
 }catch(error){console.warn('Small Bako search places:',error.message);}
}
function combine(){items=base.concat(places,apns);if(term)render();}
async function loadParcels(){
 if(parcelReady)return;
 if(apnPromise)return apnPromise;
 apnPromise=(async()=>{
  try{
   const res=await fetch('./data/building-parcels.json');
   if(!res.ok)throw Error('APN snapshot unavailable');
   const d=await res.json();
   const map=new Map();
   const state=window.smallBakoTrafficState?.();
   const builds=new Map((state?.buildings||[]).map(b=>[String(b.id),b]));
   for(const [rawId,match] of Object.entries(d.records||{})){
    const building=builds.get(String(Math.abs(Number(rawId))));
    if(!building)continue;
    const point=loc(building.cx,building.cz);
    if(!inside(point))continue;
    for(const parcel of match.parcels||[]){
     if(!/^\d{8}$/.test(parcel.apn))continue;
     const prev=map.get(parcel.apn);
     const preferred=normalize(parcel.address).length>normalize(prev?.address).length;
     if(!prev||preferred){
      map.set(parcel.apn,{id:'apn:'+parcel.apn,kind:'parcel',name:'APN '+parcel.apn,
       type:'Kern County-assigned parcel · City GIS',address:safe(parcel.address),
       buildingId:building.id,lat:point.lat,lon:point.lon,apn:parcel.apn});
     }
    }
   }
   apns=[...map.values()];parcelReady=true;combine();
  }catch(error){console.warn('Small Bako search parcels:',error.message);}
  finally{apnPromise=null;}
 })();
 return apnPromise;
}
function score(item,q,qcompact){
 const name=normalize(item.name),address=normalize(item.address);
 const ncompact=compact(item.name),acompact=compact(item.address);
 let rank=-1;
 if(name===q||ncompact===qcompact)rank=110;
 else if(name.startsWith(q)||ncompact.startsWith(qcompact))rank=84;
 else if(name.includes(q)||ncompact.includes(qcompact))rank=55;
 else if(address&&address.startsWith(q)||acompact&&acompact.startsWith(qcompact))rank=45;
 else if(address.includes(q)||acompact.includes(qcompact))rank=25;
 if(rank<0)return rank;
 // Favor exact named places and the street name over aliases/long addresses.
 return rank+(item.kind==='business'?6:item.kind==='road'?5:item.kind==='parcel'?4:0);
}
function resultsFor(query){
 const q=normalize(query),qc=compact(query);
 if(q.length<2&&!/^\d+$/.test(q))return [];
 if(!qc)return [];
 return items.map(x=>({item:x,rank:score(x,q,qc)})).filter(x=>x.rank>=0)
  .sort((a,b)=>b.rank-a.rank||a.item.name.localeCompare(b.item.name))
  .slice(0,10).map(x=>x.item);
}
function clearList(){
 results.replaceChildren();results.hidden=true;input.setAttribute('aria-expanded','false');
 active=-1;shown=[];lastResultCount=0;
}
function setActive(i){
 active=i;
 const rows=[...results.querySelectorAll('[role="option"]')];
 rows.forEach((el,k)=>{
  el.setAttribute('aria-selected',String(k===i));
  if(k===i){input.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'});}
 });
 if(i<0)input.removeAttribute('aria-activedescendant');
}
function render(){
 const query=input.value.trim();term=query;
 if(!query){clearList();status.textContent='Search businesses, streets, landmarks, addresses & APNs';return;}
 shown=resultsFor(query);lastResultCount=shown.length;
 results.replaceChildren();results.hidden=false;input.setAttribute('aria-expanded','true');
 const maybeParcels=/^(?:apn\s*)?\d|^\d|^\d{1,6}\s|^\d+\s+\w/i.test(query);
 if(maybeParcels&&!parcelReady&&!apnPromise)loadParcels();
 for(const [i,item] of shown.entries()){
  const btn=document.createElement('button');btn.type='button';btn.id='searchHit'+i;
  btn.className='searchHit';btn.setAttribute('role','option');btn.setAttribute('aria-selected','false');
  const icon=document.createElement('span');icon.textContent=ICON[item.kind]||'📍';
  const body=document.createElement('span');body.className='searchHitCopy';
  const title=document.createElement('strong');title.textContent=item.name;
  const desc=document.createElement('small');
  desc.textContent=item.address&&!String(item.type).toLowerCase().includes(item.address.toLowerCase())?
   item.type+' · '+item.address:item.type;
  body.append(title,desc);btn.append(icon,body);
  btn.addEventListener('click',()=>choose(item));results.append(btn);
 }
 if(!shown.length){
  const note=document.createElement('div');note.className='searchEmpty';
  note.textContent=apnPromise?'Searching county parcel numbers…':
   (mapReady&&placeReady?'No mapped match within Downtown–Brundage. Try another street, business or APN.':'Loading local map records…');
  results.append(note);
 }
 status.textContent=shown.length+' mapped '+(shown.length===1?'match':'matches')+' · Downtown–Brundage only';
 setActive(-1);
}
function updatePin(){
 if(!selected)return;
 const state=window.smallBakoTrafficState?.();if(!state?.ready)return;
 const p=world(selected),screen=state.project(p.x,p.z,0);
 if(!Number.isFinite(screen?.x)||screen.x<-50||screen.x>innerWidth+50||
    screen.y<-80||screen.y>innerHeight+70){pin.hidden=true;return;}
 pin.hidden=false;pin.style.left=screen.x+'px';pin.style.top=screen.y+'px';
}
function choose(item){
 input.value=item.name;term=item.name;selected=item;clearList();input.blur();
 status.textContent=item.kind==='parcel'?
  'Mapped assessed parcel · verify ownership with Kern County':
  item.kind==='road'?'OSM street geometry · drawn width is approximate':
  'Mapped place in Downtown–Brundage';
 const focus=window.smallBakoSearchNavigate;
 if(typeof focus==='function'){
  focus({lat:item.lat,lon:item.lon,zoom:2.05,suppressInfo:item.kind==='business',buildingId:item.kind==='building'||item.kind==='parcel'?item.buildingId:null,
   caption:item.kind==='road'?'🛣️ '+item.name:item.kind==='parcel'?'🏠 '+item.name:'📍 '+item.name});
 }else window.smallBakoFocusPoint?.(item.lat,item.lon,2.05);
 if(item.kind==='business')window.smallBakoBusinessShow?.(item.data,false);
 updatePin();
}
input.addEventListener('input',render);
input.addEventListener('focus',()=>{if(input.value.trim())render();});
input.addEventListener('keydown',event=>{
 if(event.key==='Escape'){clearList();input.blur();return;}
 if(event.key==='ArrowDown'||event.key==='ArrowUp'){
  if(results.hidden)return;
  event.preventDefault();setActive(Math.max(0,Math.min(shown.length-1,active+(event.key==='ArrowDown'?1:-1))));
 }
 if(event.key==='Enter'&&shown.length){
  event.preventDefault();choose(shown[active<0?0:active]);
 }
});
close.addEventListener('click',()=>{input.value='';term='';selected=null;pin.hidden=true;clearList();
 status.textContent='Search businesses, streets, landmarks, addresses & APNs';input.focus();});
document.addEventListener('keydown',event=>{
 if(event.altKey)return;
 if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
  event.preventDefault();input.focus();input.select();
 }else if(event.key==='/'&&!event.ctrlKey&&!event.metaKey&&
  !event.target?.matches?.('input,textarea,select,[contenteditable]')){
  event.preventDefault();input.focus();
 }
});
document.addEventListener('pointerdown',event=>{if(!widget.contains(event.target))clearList();});
window.addEventListener('small-bako-roads-ready',()=>{indexMap();updatePin();});
window.addEventListener('small-bako-view-changed',updatePin);
window.addEventListener('resize',updatePin);
window.smallBakoSearchState=()=>({
 ready:mapReady,placesReady:placeReady,parcelReady,
 indexed:items.length,roads:base.filter(x=>x.kind==='road').length,
 businesses:places.length,parcels:apns.length,
 count:lastResultCount,results:shown.map(x=>({name:x.name,kind:x.kind})),
 selected:selected?.name||null
});
indexMap();loadPlaces();
})();
