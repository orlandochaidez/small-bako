/* Small Bako real named businesses and places.
 * Data: OpenStreetMap contributors (ODbL). Names/locations may be outdated.
 * Not an advertisement and not a claim of current business operation.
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
const categories={food:['🍽️','#cd7754'],shops:['🛍️','#806da8'],services:['🔧','#517a9e'],lodging:['🏨','#99704f'],culture:['🎭','#a2658e'],civic:['🏛️','#759075']};
const area={lat:35.3741,lon:-119.0192};
const lonScale=111320*Math.cos(area.lat*Math.PI/180),latScale=111132;
let enabled=false,places=[],selected=null,screenPins=[],w=0,h=0,dpr=1;
let queued=false;
function project(p){
 const state=window.smallBakoTrafficState?.();if(!state?.ready)return null;
 return state.project((p.lon-area.lon)*lonScale,-(p.lat-area.lat)*latScale,0);
}
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);
 schedule();
}
function schedule(){
 if(queued)return;queued=true;
 requestAnimationFrame(()=>{queued=false;draw();});
}
function draw(){
 ctx.clearRect(0,0,w,h);screenPins=[];
 if(!enabled||!window.smallBakoTrafficState?.()?.ready)return;
 const z=window.smallBakoTrafficState().zoom;
 if(z<.48)return;
 // Avoid flooding the whole map with business pins when zoomed out.
 const radius=Math.max(4,Math.min(8,3.5*z+2));
 const visible=places.filter(p=>(!filter.value||filter.value==='all'||p.category===filter.value));
 for(const p of visible){
  const pos=project(p);if(!pos||pos.x<-20||pos.x>w+20||pos.y<-20||pos.y>h+20)continue;
  const [icon,color]=categories[p.category]||categories.services;
  ctx.save();ctx.shadowColor='#21453655';ctx.shadowBlur=p===selected?8:3;
  ctx.beginPath();ctx.arc(pos.x,pos.y-radius,radius,0,Math.PI*2);
  ctx.fillStyle=p===selected?'#f7c374':'#fff6e9';ctx.fill();
  ctx.lineWidth=p===selected?2:1;ctx.strokeStyle=color;ctx.stroke();
  ctx.shadowBlur=0;
  if(z>1.5){
   ctx.font=Math.max(10,Math.min(14,7*z))+'px system-ui';
   ctx.textAlign='center';ctx.fillText(icon,pos.x,pos.y-radius+3);
  }else{
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(pos.x,pos.y-radius,Math.max(2,radius*.45),0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  screenPins.push({...pos,p,radius});
 }
}
function show(p,center=false){
 selected=p;
 detail.replaceChildren();
 const title=document.createElement('strong');title.textContent=p.name;
 const descriptor=document.createElement('p');
 descriptor.textContent=p.type.replaceAll('_',' ')+' · '+(p.address||'Address not mapped');
 descriptor.style.margin='6px 0';
 const source=document.createElement('a');
 source.href='https://www.openstreetmap.org/'+p.osm_type+'/'+p.osm_id;
 source.target='_blank';source.rel='noopener noreferrer';
 source.textContent='View actual mapped place ↗';
 const notice=document.createElement('small');
 notice.textContent=' OpenStreetMap listing, not verified open or operating';
 notice.style.display='block';notice.style.marginTop='7px';
 detail.append(title,descriptor,source,notice);
 detail.hidden=false;
 if(center)window.smallBakoFocusPoint?.(p.lat,p.lon,1.9);
 schedule();
}
function hitTest(x,y){
 if(!enabled)return null;
 let best=null,dist=15;
 for(const hit of screenPins){
  const distance=Math.hypot(x-hit.x,y-(hit.y-hit.radius));
  if(distance<dist){best=hit.p;dist=distance;}
 }
 return best;
}
function renderList(){
 list.replaceChildren();
 if(!enabled)return;
 const needle=search.value.toLowerCase().trim();
 const selectedCategory=filter.value;
 const matches=places.filter(p=>(!needle||p.name.toLowerCase().includes(needle)||p.address?.toLowerCase().includes(needle)) &&
   (selectedCategory==='all'||p.category===selectedCategory));
 count.textContent=matches.length+' real mapped place'+(matches.length===1?'':'s')+' · OSM listings may be outdated';
 const state=window.smallBakoTrafficState?.();
 if(state?.ready){
  const middle=state.project(0,0);
  matches.sort((a,b)=>{
   const pa=project(a),pb=project(b);
   return Math.hypot(pa.x-w/2,pa.y-h/2)-Math.hypot(pb.x-w/2,pb.y-h/2);
  });
 }
 for(const p of matches.slice(0,55)){
  const b=document.createElement('button');
  b.type='button';b.className='businessItem';
  b.textContent=(categories[p.category]?.[0]||'📍')+' '+p.name;
  b.title=(p.address||p.type)+' · click to zoom to mapped location';
  b.addEventListener('click',()=>show(p,true));
  list.append(b);
 }
 if(!matches.length){
  const div=document.createElement('small');div.textContent='No mapped listings matched this search.';list.append(div);
 }
 schedule();
}
async function load(){
 count.textContent='Loading named businesses…';
 try{
  const response=await fetch('./data/businesses.json',{cache:'no-store'});
  if(!response.ok)throw Error('Businesses data HTTP '+response.status);
  const raw=await response.json();
  if(!Array.isArray(raw.places))throw Error('Invalid business data');
  places=raw.places.filter(p=>p&&typeof p.name==='string'&&typeof p.osm_type==='string'&&
    Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat>35.34&&p.lat<35.39&&p.lon>-119.04&&p.lon<-119);
  renderList();
 }catch(e){
  count.textContent='Business dataset unavailable · try again later';
  console.warn('Small Bako mapped businesses:',e);
 }
}
function setOpen(next){
 enabled=!!next;panel.hidden=!enabled;
 toggle.setAttribute('aria-pressed',String(enabled));
 toggle.textContent=enabled?'🏪 Hide businesses':'🏪 Businesses';
 if(enabled){renderList();if(!places.length)load();}
 else {selected=null;screenPins=[];}
 schedule();
}
toggle.addEventListener('click',()=>setOpen(!enabled));
close?.addEventListener('click',()=>setOpen(false));
search.addEventListener('input',renderList);
filter.addEventListener('change',renderList);
window.smallBakoBusinessHitTest=hitTest;
window.smallBakoBusinessShow=show;
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',schedule);
window.addEventListener('resize',resize);
resize();
})();
