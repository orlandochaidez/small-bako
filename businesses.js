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
const categories={
 food:['🍽️','#ba6b4f'],shops:['🛍️','#826ca5'],services:['🔧','#547ea1'],
 lodging:['🏨','#986d44'],culture:['🎭','#99648c'],civic:['🏛️','#688c70']
};
const area={lat:35.3741,lon:-119.0192};
const lonScale=111320*Math.cos(area.lat*Math.PI/180),latScale=111132;
let enabled=false,loading=false,places=[],selected=null,screenPins=[],w=0,h=0,dpr=1,queued=false;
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
function draw(){
 ctx.clearRect(0,0,w,h);screenPins=[];
 const view=state();
 if(!enabled||!view?.ready||view.zoom<.3)return;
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
 // Real names appear as floating map labels only when zoomed in.
 // A label identifies an OSM/Overture point, not a surveyed physical storefront.
 if(view.zoom>=2.35){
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
 notice.textContent=(p.source==='overture'?'Overture Maps':'OpenStreetMap')+' location · Listing not verified open or operating';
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
 if(!enabled)return null;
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
  const response=await fetch('./data/businesses.json',{cache:'no-store'});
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
  renderList();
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
window.smallBakoBusinessHitTest=hitTest;
window.smallBakoBusinessShow=show;
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',()=>{schedule();if(enabled)renderList();});
window.addEventListener('resize',resize);
resize();
})();