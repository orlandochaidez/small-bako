/* Small Bako map places: credited OSM + Overture records, not verified active shops.
 * The current illustrated geography is Downtown to Brundage Lane.
 * All visible pins use mapped point coordinates; decorative storefronts are separate.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('businessLayer');
const panel=document.getElementById('businessPanel');
const toggle=document.getElementById('businessToggle');
if(!canvas||!panel||!toggle)return;
const ctx=canvas.getContext('2d');
if(!ctx)return;
const search=document.getElementById('businessSearch');
const filter=document.getElementById('businessFilter');
const list=document.getElementById('businessList');
const detail=document.getElementById('businessDetail');
const count=document.getElementById('businessCount');
const close=document.getElementById('businessClose');
const favoriteOnly=document.getElementById('businessFavorites');
const exportButton=document.getElementById('businessExport');
const storefrontToggle=document.getElementById('storefrontToggle');
const storefrontStatus=document.getElementById('storefrontStatus');
const storefrontTour=document.getElementById('storefrontTour');
const nameToggle=document.getElementById('placeNamesToggle');
const categories={
 food:['🍽️','#ba6b4f'],shops:['🛍️','#826ca5'],services:['🔧','#547ea1'],
 lodging:['🏨','#986d44'],culture:['🎭','#99648c'],civic:['🏛️','#688c70']
};
const area={lat:35.3741,lon:-119.0192};
const lonScale=111320*Math.cos(area.lat*Math.PI/180),latScale=111132;
let enabled=false,loading=false,places=[],selected=null,screenPins=[],storefrontCards=[],screenNameLabels=[],w=0,h=0,dpr=1,queued=false;
let placeNamesOn=true,printedNames=0;
let tourIndex=0;
let lastListKey='',metadata=null;
const saved=new Set();
try{for(const id of JSON.parse(localStorage.getItem('small-bako-saved-places')||'[]'))if(typeof id==='string')saved.add(id);}catch{}
const placeId=p=>p.source==='overture'?'ov:'+p.overture_id:'osm:'+p.osm_type+'/'+p.osm_id;
const safeUrl=u=>typeof u==='string'&&/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(u)?u:'';
const readable=x=>String(x||'place').replaceAll('_',' ');
function state(){return window.smallBakoTrafficState?.();}
function project(p){
 const view=state();if(!view?.ready)return null;
 return view.project((p.lon-area.lon)*lonScale,-(p.lat-area.lat)*latScale,0);
}
function schedule(){
 if(queued)return;queued=true;
 requestAnimationFrame(()=>{queued=false;draw();});
}
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.setTransform(dpr,0,0,dpr,0,0);schedule();
}
function filtered(){
 const query=search.value.trim().toLocaleLowerCase();
 return places.filter(p=>(filter.value==='all'||p.category===filter.value)
  &&(!favoriteOnly?.checked||saved.has(placeId(p)))
  &&(!query||[p.name,p.address,p.type].some(value=>String(value||'').toLocaleLowerCase().includes(query))));
}
function drawPin(x,y,radius,color,label,active=false){
 ctx.save();
 ctx.shadowBlur=active?9:3;ctx.shadowColor='#21453666';
 ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
 ctx.fillStyle=active?'#ffdc85':'#fff9ed';ctx.fill();
 ctx.strokeStyle=color;ctx.lineWidth=active?2.5:1.5;ctx.stroke();
 ctx.shadowBlur=0;
 ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='bold '+(label.length>2?10:Math.max(11,radius*.93))+'px system-ui';
 ctx.fillText(label,x,y+.3);
 ctx.restore();
}
// These are real source-attributed place names, not fabricated shop signs.
function drawPlaceNames(view){
 screenNameLabels=[];printedNames=0;
 if(!placeNamesOn||view.zoom<.64||!places.length)return;
 const limit=Math.min(w<650?14:37,view.zoom<1?9:view.zoom<1.5?17:view.zoom<2.2?27:40);
 const fs=view.zoom>=2?11:10;
 ctx.save();ctx.font='600 '+fs+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 const boxes=[],seen=new Map(),candidates=[];
 for(const place of places){
  if(!place.name||place.name.length>95)continue;
  const p=project(place);if(!p||p.x<25||p.x>w-25||p.y<45||p.y>h-55)continue;
  // Near-identical provider entries should not print duplicate names.
  const key=place.name.trim().toLowerCase();
  const loc=Math.round(place.lat*2000)+','+Math.round(place.lon*2000);
  if(seen.get(key)?.has(loc))continue;
  if(!seen.has(key))seen.set(key,new Set());
  seen.get(key).add(loc);
  const weight=({lodging:25,culture:24,civic:21,food:12,shops:8,services:5}[place.category]||0)+
    (place.source==='osm'?5:0)+(saved.has(placeId(place))?22:0);
  const distance=Math.hypot((p.x-w*.5)/(w||1),(p.y-h*.47)/(h||1));
  candidates.push({place,x:p.x,y:p.y,score:weight-distance*24});
 }
 candidates.sort((a,b)=>b.score-a.score||a.place.name.localeCompare(b.place.name));
 for(const item of candidates){
  if(printedNames>=limit)break;
  const label=item.place.name.length>26?item.place.name.slice(0,25).trimEnd()+'…':item.place.name;
  const bw=Math.min(225,Math.ceil(ctx.measureText(label).width+15)),bh=fs+11;
  const left=item.x-bw/2,top=item.y-22-bh/2;
  if(left<6||top<6||left+bw>w-6||top+bh>h-6)continue;
  if(boxes.some(b=>left<b.x+b.w+7&&left+bw+7>b.x&&top<b.y+b.h+5&&top+bh+5>b.y))continue;
  ctx.fillStyle='#fffaf0ef';ctx.strokeStyle='#9dbeb29c';ctx.lineWidth=.9;
  ctx.beginPath();ctx.roundRect(left,top,bw,bh,6);ctx.fill();ctx.stroke();
  ctx.fillStyle='#285b50';ctx.fillText(label,item.x,top+bh/2);
  ctx.beginPath();ctx.arc(item.x,item.y-2,2.7,0,Math.PI*2);
  ctx.fillStyle=(categories[item.place.category]||categories.services)[1];ctx.fill();
  boxes.push({x:left,y:top,w:bw,h:bh});
  screenNameLabels.push({place:item.place,x:left,y:top,w:bw,h:bh});
  printedNames++;
 }
 ctx.restore();
}
function draw(){
 ctx.clearRect(0,0,w,h);screenPins=[];storefrontCards=[];screenNameLabels=[];printedNames=0;
 const view=state();
 if(!view?.ready||view.zoom<.3)return;
 if(!enabled){
  drawPlaceNames(view);
  if(storefrontStatus)storefrontStatus.textContent='Zoom in to explore miniature storefronts';
  return;
 }
 // Project only the filtered records; cap visual density with screen-space clusters.
 const raw=[];
 for(const p of filtered()){
  const pos=project(p);
  if(!pos||pos.x<-32||pos.x>w+32||pos.y<-32||pos.y>h+32)continue;
  raw.push({p,x:pos.x,y:pos.y});
 }
 const gridSize=view.zoom<1.35?54:view.zoom<2.1?38:0;
 const cells=new Map();
 for(const item of raw){
  const k=gridSize?Math.floor(item.x/gridSize)+','+Math.floor(item.y/gridSize):placeId(item.p);
  if(!cells.has(k))cells.set(k,[]);
  cells.get(k).push(item);
 }
 for(const group of cells.values()){
  const head=group[0],isCluster=group.length>1;
  const x=group.reduce((a,b)=>a+b.x,0)/group.length;
  const y=group.reduce((a,b)=>a+b.y,0)/group.length;
  const active=!isCluster&&selected&&placeId(head.p)===placeId(selected);
  const radius=isCluster?14:Math.max(6,Math.min(12,5+view.zoom*2));
  const color=isCluster?'#335f64':(categories[head.p.category]||categories.services)[1];
  const label=isCluster?String(group.length):(view.zoom>1.35?(categories[head.p.category]||categories.services)[0]:'•');
  drawPin(x,y-radius,radius,color,label,active);
  screenPins.push({x,y:y-radius,radius,place:isCluster?
   {__cluster:true,lat:group.reduce((a,b)=>a+b.p.lat,0)/group.length,
    lon:group.reduce((a,b)=>a+b.p.lon,0)/group.length,count:group.length}:head.p});
 }
 // Storefronts use the *actual mapped coordinate* as a tether anchor.
 // An OSM building is only called a match for the same OSM way or mapped name.
 const art=window.SmallBakoStorefrontArt;
 if(storefrontToggle?.checked&&art){
  storefrontCards=art.layout(screenPins,view,{width:w,height:h},{
   saved:p=>saved.has(placeId(p)),
   selected:p=>!!selected&&placeId(p)===placeId(selected)
  });
  art.paintAll(ctx,storefrontCards,p=>!!selected&&placeId(p)===placeId(selected));
 }
 if(storefrontStatus){
  const matched=storefrontCards.filter(s=>!!s.building).length;
  const message=view.zoom<1.45
   ?'Zoom closer (or use Showcase) to see illustrated storefronts'
   :storefrontToggle?.checked
    ?storefrontCards.length+' illustrated signs visible · '+matched+' matched to named OSM buildings'
    :'Storefront artwork hidden · regular location pins remain';
  if(storefrontStatus.textContent!==message)storefrontStatus.textContent=message;
 }
 // Fall back to floating place-name labels when the miniature artwork is off.
 if(placeNamesOn&&view.zoom>=.67&&view.zoom<2.35)drawPlaceNames(view);
 if(placeNamesOn&&view.zoom>=2.35&&!storefrontToggle?.checked){
  const occupied=[];let printed=0;
  const singles=screenPins.filter(hit=>!hit.place.__cluster)
   .sort((a,b)=>Number(b.place===selected)-Number(a.place===selected));
  for(const pin of singles){
   if(printed>=24)break;
   const name=pin.place.name.slice(0,30);
   ctx.font='600 11px system-ui';
   const tw=Math.ceil(ctx.measureText(name).width),bw=tw+12,bh=18;
   const left=pin.x+pin.radius+5,top=pin.y-bh/2;
   if(left<4||top<6||left+bw>w-6||top+bh>h-6)continue;
   if(occupied.some(b=>left<b.x+b.w+5&&left+bw+5>b.x&&top<b.y+b.h+4&&top+bh+4>b.y))continue;
   ctx.save();ctx.fillStyle='#fffaf1e8';ctx.fillRect(left,top,bw,bh);
   ctx.strokeStyle='#c6d8cf';ctx.strokeRect(left+.5,top+.5,bw-1,bh-1);
   ctx.fillStyle='#31554b';ctx.textAlign='left';ctx.textBaseline='middle';
   ctx.fillText(name,left+6,top+bh/2);ctx.restore();
   occupied.push({x:left,y:top,w:bw,h:bh});printed++;
  }
 }
}
function addLink(container,title,url){
 if(!url)return;
 const a=document.createElement('a');
 a.href=url;a.textContent=title;a.target='_blank';a.rel='noopener noreferrer';
 container.append(a);
}
function show(p,center=false){
 if(p?.__cluster){
  window.smallBakoFocusPoint?.(p.lat,p.lon,Math.min(3.5,Math.max(1.8,(state()?.zoom||1)*1.7)));
  return;
 }
 if(!p)return;
 if(!enabled)setOpen(true);
 selected=p;detail.replaceChildren();
 const title=document.createElement('strong');title.textContent=p.name;
 const desc=document.createElement('p');
 desc.textContent=readable(p.type)+' · '+(p.address||'Street address not mapped');
 desc.style.margin='7px 0';
 const actions=document.createElement('div');actions.className='businessLinks';
 const coords=p.lat.toFixed(6)+','+p.lon.toFixed(6);
 addLink(actions,'📍 Directions','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(coords));
 addLink(actions,'🌐 Website',safeUrl(p.website));
 if(p.phone&&/^[+0-9() .-]{7,30}$/.test(p.phone)){
  const a=document.createElement('a');a.href='tel:'+p.phone.replace(/[^+0-9]/g,'');
  a.textContent='📞 Call';actions.append(a);
 }
 if(p.osm_type&&Number.isFinite(Number(p.osm_id))){
  addLink(actions,'OSM record','https://www.openstreetmap.org/'+p.osm_type+'/'+p.osm_id);
 }else if(p.source==='overture'){
  addLink(actions,'Overture source','https://explore.overturemaps.org/');
 }
 const saveBtn=document.createElement('button');saveBtn.type='button';saveBtn.className='businessSave';
 const setLabel=()=>{saveBtn.textContent=saved.has(placeId(p))?'★ Saved':'☆ Save place';};
 setLabel();
 saveBtn.addEventListener('click',()=>{toggleSaved(p);setLabel();});
 const notice=document.createElement('small');
 notice.textContent=(p.source==='overture'?'Overture Maps':'OpenStreetMap')+
  ' mapped location · Miniature signs are original illustrations, not actual logos or surveyed shopfronts. Business operation not verified.';
 notice.style.display='block';notice.style.marginTop='8px';
 detail.append(title,desc,actions,saveBtn,notice);detail.hidden=false;
 if(center)window.smallBakoFocusPoint?.(p.lat,p.lon,Math.max(1.9,state()?.zoom||1.9));
 schedule();
}
function toggleSaved(p){
 const id=placeId(p);
 if(saved.has(id))saved.delete(id);else saved.add(id);
 try{localStorage.setItem('small-bako-saved-places',JSON.stringify([...saved]));}catch{}
 renderList();schedule();
}
function hitTest(x,y){
 if(placeNamesOn){for(let i=screenNameLabels.length-1;i>=0;i--){const b=screenNameLabels[i];if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return b.place;}}
 if(!enabled)return null;
 const artHit=window.SmallBakoStorefrontArt?.hitTest(storefrontCards,x,y);
 if(artHit)return artHit;
 let best=null,distance=Infinity;
 for(const hit of screenPins){
  const d=Math.hypot(hit.x-x,hit.y-y);
  if(d<Math.max(18,hit.radius+4)&&d<distance){
   distance=d;best=hit.place;
  }
 }
 return best;
}
function renderList(){
 list.replaceChildren();
 if(!enabled)return;
 const matches=filtered();
 const view=state();
 if(view?.ready)matches.sort((a,b)=>{
  const pa=project(a),pb=project(b);
  return Math.hypot(pa.x-w/2,pa.y-h/2)-Math.hypot(pb.x-w/2,pb.y-h/2);
 });
 const others=metadata?.updated_at?' · Data '+new Date(metadata.updated_at).toLocaleDateString():'';
 count.textContent=matches.length+' of '+places.length+' mapped places · '+saved.size+' saved'+others;
 for(const p of matches.slice(0,85)){
  const row=document.createElement('div');row.className='businessListRow';
  const b=document.createElement('button');b.type='button';b.className='businessItem';
  b.textContent=(categories[p.category]?.[0]||'📍')+' '+p.name;
  b.title=(p.address||readable(p.type))+' · Locate mapped place';
  b.addEventListener('click',()=>show(p,true));
  const star=document.createElement('button');star.type='button';star.className='businessStar';
  star.textContent=saved.has(placeId(p))?'★':'☆';
  star.title=saved.has(placeId(p))?'Remove saved place':'Save place';
  star.setAttribute('aria-label',star.title+' '+p.name);
  star.addEventListener('click',()=>toggleSaved(p));
  row.append(b,star);list.append(row);
 }
 if(!matches.length){
  const msg=document.createElement('small');msg.textContent='No places matched. Try another category or search.';list.append(msg);
 }else if(matches.length>85){
  const msg=document.createElement('small');msg.textContent='Showing 85 nearest matches. Search to narrow the list.';list.append(msg);
 }
 schedule();
}
function showcase(){
 // One-click example always begins from an OSM-mapped building where possible.
 const favorites=places.filter(p=>p.source==='osm'&&p.osm_type==='way'
  &&['food','shops','lodging','culture'].includes(p.category));
 if(!favorites.length){count.textContent='No mapped showcase locations available';return;}
 const featured=favorites.find(p=>p.name==='Padre Hotel');
 const ordered=featured?[featured,...favorites.filter(p=>p!==featured)]:favorites;
 if(!tourIndex){
  search.value='';filter.value='all';if(favoriteOnly)favoriteOnly.checked=false;
 }
 if(storefrontToggle)storefrontToggle.checked=true;
 const chosen=ordered[tourIndex%ordered.length];tourIndex++;
 show(chosen,true);
 window.smallBakoFocusPoint?.(chosen.lat,chosen.lon,2.65);
 renderList();
}
function exportCsv(){
 const matches=filtered();
 const headers=['name','category','type','address','phone','website','lat','lon','source'];
 const cell=(v,key)=>{
  let value=String(v??'');
  // Untrusted place names/contact strings must not become spreadsheet formulas.
  if(key!=='lat'&&key!=='lon'&&/^\s*[=+\-@]/.test(value))value="'"+value;
  return '"'+value.replaceAll('"','""')+'"';
 };
 const csv=[headers.join(','),...matches.map(p=>headers.map(key=>cell(p[key],key)).join(','))].join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});
 const href=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=href;a.download='small-bako-mapped-places.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(href),1000);
}
async function load(){
 if(loading)return;
 loading=true;count.textContent='Loading mapped places…';
 try{
  const response=await fetch('./data/businesses.json',{cache:'default'});
  if(!response.ok)throw Error('Business dataset HTTP '+response.status);
  const raw=await response.json();
  if(!Array.isArray(raw.places))throw Error('Unexpected map places format');
  places=raw.places.filter(p=>p&&typeof p.name==='string'&&p.name.length>0
    &&['food','shops','services','lodging','culture','civic'].includes(p.category)
    &&Number.isFinite(p.lat)&&Number.isFinite(p.lon)
    &&p.lat>=35.3525&&p.lat<=35.3792&&p.lon>=-119.0265&&p.lon<=-119.0115
    &&((['node','way','relation'].includes(p.osm_type)&&Number.isFinite(Number(p.osm_id)))
       ||(p.source==='overture'&&typeof p.overture_id==='string')));
  metadata=raw;
  renderList();schedule();
 }catch(error){
  count.textContent='Place data unavailable · try closing and reopening';
  console.warn('Small Bako mapped places:',error);
 }finally{loading=false;}
}
function setOpen(next){
 enabled=!!next;panel.hidden=!enabled;
 toggle.setAttribute('aria-pressed',String(enabled));
 toggle.textContent=enabled?'🏪 Hide businesses':'🏪 Businesses';
 if(enabled){renderList();if(!places.length)load();}
 else {selected=null;screenPins=[];detail.hidden=true;}
 schedule();
}
toggle.addEventListener('click',()=>setOpen(!enabled));
close?.addEventListener('click',()=>setOpen(false));
search.addEventListener('input',renderList);
filter.addEventListener('change',renderList);
favoriteOnly?.addEventListener('change',renderList);
exportButton?.addEventListener('click',exportCsv);
storefrontToggle?.addEventListener('change',schedule);
storefrontTour?.addEventListener('click',showcase);
function setNameLabels(active){
 placeNamesOn=!!active;
 if(nameToggle){nameToggle.setAttribute('aria-pressed',String(placeNamesOn));nameToggle.textContent=placeNamesOn?'📍 Hide place names':'📍 Show place names';}
 if(placeNamesOn&&!places.length)load();
 schedule();
}
nameToggle?.addEventListener('click',()=>setNameLabels(!placeNamesOn));
window.smallBakoPlaceNameState=()=>({enabled:placeNamesOn,loaded:places.length,visible:printedNames,
 labels:screenNameLabels.map(x=>({name:x.place.name,source:x.place.source||'osm',box:{x:x.x,y:x.y,w:x.w,h:x.h}}))});
window.smallBakoStorefrontState=()=>({
 enabled,artEnabled:!!storefrontToggle?.checked,
 visible:storefrontCards.length,matchedBuildings:storefrontCards.filter(s=>!!s.building).length,
 cards:storefrontCards.map(s=>({name:s.place.name,buildingId:s.building?.id||null,box:{...s.box}}))
});
window.smallBakoBusinessHitTest=hitTest;
window.smallBakoBusinessShow=show;
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',()=>{schedule();if(enabled)renderList();});
window.addEventListener('resize',resize);
resize();
if(placeNamesOn)load();
})();