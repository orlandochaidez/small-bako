/* Optional parcel watchlist. User research stays in this browser (localStorage)
 * until explicitly exported. It is never sent to GitHub or to our GIS sources.
 * Official APN/lot shapes come from Property Explorer; owner facts are user-entered.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const toggle=document.getElementById('watchlistToggle');
const panel=document.getElementById('watchlistPanel');
const closeButton=document.getElementById('watchlistClose');
const list=document.getElementById('watchlistItems');
const status=document.getElementById('watchlistStatus');
const editor=document.getElementById('watchlistEditor');
const title=document.getElementById('watchlistEditTitle');
const stageInput=document.getElementById('watchlistStage');
const ownerInput=document.getElementById('watchlistOwnerStatus');
const ownerNotes=document.getElementById('watchlistOwnerNotes');
const dealNotes=document.getElementById('watchlistDealNotes');
const offerInput=document.getElementById('watchlistOffer');
const resaleInput=document.getElementById('watchlistResale');
const zoneDisplay=document.getElementById('watchlistZone');
const refreshZone=document.getElementById('watchlistRefreshZone');
const removeButton=document.getElementById('watchlistRemove');
const csvButton=document.getElementById('watchlistCSV');
const backupButton=document.getElementById('watchlistBackup');
const importInput=document.getElementById('watchlistImport');
const info=document.getElementById('info');
if(!toggle||!panel||!list||!status||!editor)return;

const STORAGE='small-bako-parcel-watchlist-v1';
const SOURCE='https://gis.bakersfieldcity.us/webmaps/rest/services/General/LandUse/MapServer/7';
const ASSESSOR='https://www.kerncounty.com/government/departments/assessor-recorder/property/assessor-property-search';
const STAGES=['Research','Contact','Due diligence','Offer','Passed'];
const OWNERS=['Not researched','Researching','Record found (verify)','Owner confirmed by user','Contacted'];
const saved=new Map();
let editing=null,storageOK=true,zoningData=null,zoningLoading=null,zoningError='',notice='';
let filtersWereVisible=false;
const numeric=v=>{
 if(v===''||v===null||v===undefined)return null;
 const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1_000_000_000?n:null;
};
const textLimit=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
 p[0]>=35.35249&&p[0]<=35.37921&&p[1]>=-119.02651&&p[1]<=-119.01149;
function sanitize(raw){
 if(!raw||typeof raw!=='object'||!/^\d{8}$/.test(String(raw.apn||'')))return null;
 const point=validPoint(raw.point)?raw.point.map(Number):null;
 const zone=raw.zone&&typeof raw.zone==='object'&&
   ['matched','not_mapped'].includes(raw.zone.state)?{
    state:raw.zone.state,code:textLimit(raw.zone.code,35),
    description:textLimit(raw.zone.description,250),
    jurisdiction:textLimit(raw.zone.jurisdiction,80),
    sourceUpdated:textLimit(raw.zone.sourceUpdated,60)
   }:null;
 return {
  apn:String(raw.apn),
  address:textLimit(raw.address,100),
  approx_sqft:numeric(raw.approx_sqft),
  has_mapped_building:typeof raw.has_mapped_building==='boolean'?raw.has_mapped_building:null,
  point,stage:STAGES.includes(raw.stage)?raw.stage:STAGES[0],
  ownerStatus:OWNERS.includes(raw.ownerStatus)?raw.ownerStatus:OWNERS[0],
  ownerNotes:textLimit(raw.ownerNotes,3000),dealNotes:textLimit(raw.dealNotes,3000),
  targetOffer:numeric(raw.targetOffer),resale:numeric(raw.resale),zone,
  savedAt:textLimit(raw.savedAt,40)||new Date().toISOString(),
  updatedAt:textLimit(raw.updatedAt,40)||new Date().toISOString()
 };
}
try{
 const raw=JSON.parse(localStorage.getItem(STORAGE)||'[]');
 if(Array.isArray(raw))for(const item of raw.slice(0,500)){
  const e=sanitize(item);if(e)saved.set(e.apn,e);
 }
}catch(e){storageOK=false;notice='Browser storage unavailable. Export JSON to keep a backup.';}
function persist(){
 try{
  localStorage.setItem(STORAGE,JSON.stringify([...saved.values()]));
  storageOK=true;return true;
 }catch(e){
  storageOK=false;notice='Browser storage blocked or full. Changes may be lost when this tab closes; export a JSON backup.';
  return false;
 }
}
function broadcast(){
 toggle.textContent='⭐ Watchlist'+(saved.size?' ('+saved.size+')':'');
 window.dispatchEvent(new Event('small-bako-watchlist-changed'));
}
function message(value=''){
 if(value)notice=value;
 status.textContent=(notice?notice+' · ':'')+
  saved.size+' saved APN'+(saved.size===1?'':'s')+
  (storageOK?' · stored on this browser only':' · session only; export a backup');
}
function value(tag,content,className=''){
 const el=document.createElement(tag);el.textContent=content;
 if(className)el.className=className;return el;
}
function button(text,click,css=''){
 const btn=document.createElement('button');btn.type='button';btn.textContent=text;
 if(css)btn.className=css;
 btn.addEventListener('click',click);return btn;
}
function zoneLine(e){
 if(!e.point)return 'Zoning: no saved map point';
 if(!e.zone)return zoningError?'Zoning: unavailable — check official records':'Zoning: awaiting sampled lookup';
 if(e.zone.state==='not_mapped')return 'Zoning: no published district at sampled point';
 return 'Sampled zoning: '+e.zone.code+(e.zone.description?' · '+e.zone.description:'');
}
function makeRow(e){
 const row=document.createElement('div');row.className='watchlistItem';
 const header=value('strong','APN '+e.apn+(e.address?' · '+e.address:''));
 const desc=value('small',[
  e.approx_sqft!==null?e.approx_sqft.toLocaleString('en-US')+' sq ft':'Unknown area',
  e.has_mapped_building===false?'No mapped building (unverified)':
   e.has_mapped_building===true?'Mapped structure':'Footprint unknown',e.stage
 ].join(' · '));
 const zone=value('small',zoneLine(e),'watchlistZoneHint');
 const actions=document.createElement('div');actions.className='watchlistActions';
 actions.append(button('Edit research',()=>edit(e.apn)),button('Locate on map',()=>openMap(e.apn)));
 row.append(header,desc,zone,actions);return row;
}
function render(){
 list.replaceChildren();
 const entries=[...saved.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.apn.localeCompare(b.apn));
 if(entries.length)for(const e of entries)list.append(makeRow(e));
 else list.append(value('small','No saved parcels yet. Enable Property Explorer, select any real APN, and choose ☆ Save parcel.'));
 if(editing&&!saved.has(editing)){editing=null;editor.hidden=true;}
 if(!editor.hidden&&editing)showZone(saved.get(editing));
 message();broadcast();
}
function sampledPoint(record){
 const ring=record?.geometry;
 if(!Array.isArray(ring)||ring.length<4)return null;
 const vertices=ring.slice(0,-1).filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite));
 if(!vertices.length)return null;
 const lat=vertices.reduce((a,p)=>a+p[0],0)/vertices.length;
 const lon=vertices.reduce((a,p)=>a+p[1],0)/vertices.length;
 return validPoint([lat,lon])?[lat,lon]:null;
}
function add(record){
 if(!record||!/^[0-9]{8}$/.test(String(record.apn||'')))return false;
 if(saved.has(record.apn)){open();edit(record.apn);return true;}
 if(saved.size>=500){notice='500 parcel limit reached. Export your watchlist before adding more.';message();return false;}
 const e=sanitize({
  apn:record.apn,address:record.address,approx_sqft:record.approx_sqft,
  has_mapped_building:record.has_mapped_building,point:sampledPoint(record)
 });
 if(!e)return false;
 saved.set(e.apn,e);persist();notice='Saved APN '+e.apn;render();
 // Load only when the user saves a parcel, not when the map initially opens.
 ensureZoning(e.apn);
 return true;
}
function remove(apn){
 if(!saved.delete(apn))return;
 editing=null;editor.hidden=true;persist();notice='Removed APN '+apn;render();
}
function appendSaveButton(record,target){
 if(!record||!target)return;
 const action=button(saved.has(record.apn)?'★ Saved — edit research':'☆ Save parcel to watchlist',()=>{
  if(saved.has(record.apn)){open();edit(record.apn);}
  else if(add(record)){action.textContent='★ Saved — edit research';}
 },'watchlistSave');
 target.append(action);
}
function open(){
 panel.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-pressed','true');
 if(info)info.hidden=true;
 const business=document.getElementById('businessPanel');
 if(business&&!business.hidden)document.getElementById('businessClose')?.click();
 const zonePanel=document.getElementById('zoningFilters');
 if(zonePanel&&!zonePanel.hidden)document.getElementById('zoningDone')?.click();
 const colors=document.getElementById('colorStudio');
 if(colors&&!colors.hidden)document.getElementById('colorsDone')?.click();
 const propertyFilters=document.getElementById('propertyFilters');
 filtersWereVisible=!!propertyFilters&&!propertyFilters.hidden;
 if(filtersWereVisible)propertyFilters.hidden=true;
 const live=document.getElementById('bakoLive');
 if(innerWidth<=800&&live&&!live.classList.contains('collapsed'))document.getElementById('liveCollapse')?.click();
 render();
}
function close(){
 if(panel.hidden)return;
 panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-pressed','false');
 editing=null;editor.hidden=true;
 const filters=document.getElementById('propertyFilters');
 if(filtersWereVisible&&filters&&window.smallBakoPropertyState?.()?.enabled)filters.hidden=false;
 filtersWereVisible=false;
}
function showZone(e){
 if(!e)return;
 zoneDisplay.textContent=zoneLine(e)+(e.zone?.sourceUpdated?' · GIS snapshot '+e.zone.sourceUpdated.slice(0,10):'')+
  '. Point-sampled only; a parcel may cross districts. Verify allowed uses with City planning.';
}
function edit(apn){
 const e=saved.get(apn);if(!e)return;
 editing=apn;editor.hidden=false;title.textContent='Research APN '+apn;
 stageInput.value=e.stage;ownerInput.value=e.ownerStatus;
 ownerNotes.value=e.ownerNotes;dealNotes.value=e.dealNotes;
 offerInput.value=e.targetOffer===null?'':String(e.targetOffer);
 resaleInput.value=e.resale===null?'':String(e.resale);
 showZone(e);
 if(!e.zone&&e.point)ensureZoning(apn);
 editor.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function saveEditor(event){
 event.preventDefault();const e=saved.get(editing);if(!e)return;
 e.stage=STAGES.includes(stageInput.value)?stageInput.value:STAGES[0];
 e.ownerStatus=OWNERS.includes(ownerInput.value)?ownerInput.value:OWNERS[0];
 e.ownerNotes=textLimit(ownerNotes.value,3000);e.dealNotes=textLimit(dealNotes.value,3000);
 e.targetOffer=numeric(offerInput.value);e.resale=numeric(resaleInput.value);
 e.updatedAt=new Date().toISOString();
 persist();notice='Research notes saved for '+e.apn;render();
}
function insideRing(ring,lat,lon){
 let found=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if(((a[0]>lat)!==(b[0]>lat))&&
      lon<(b[1]-a[1])*(lat-a[0])/(b[0]-a[0])+a[1])found=!found;
 }
 return found;
}
function matchZone(point){
 if(!zoningData||!point)return null;
 for(const f of zoningData.features){
  if(!f||typeof f.code!=='string'||!Array.isArray(f.geometry))continue;
  for(const poly of f.geometry){
   let inside=false;
   for(const ring of poly)if(Array.isArray(ring)&&ring.length>=4&&insideRing(ring,point[0],point[1]))inside=!inside;
   if(inside)return f;
  }
 }
 return null;
}
async function fetchZoning(){
 if(zoningData)return zoningData;
 if(zoningLoading)return zoningLoading;
 zoningLoading=(async()=>{
  const response=await fetch('./data/zoning.json',{cache:'default'});
  if(!response.ok)throw Error('GIS snapshot HTTP '+response.status);
  const data=await response.json();
  if(data.source_url!==SOURCE||!Array.isArray(data.features)||data.features.length<100)
   throw Error('Unverified zoning data');
  zoningData=data;return data;
 })();
 try{return await zoningLoading;}
 finally{zoningLoading=null;}
}
async function ensureZoning(apn){
 const current=saved.get(apn);
 if(!current||!current.point)return;
 try{
  const data=await fetchZoning();
  const e=saved.get(apn);if(!e||!e.point)return;
  const f=matchZone(e.point);
  e.zone=f?{
   state:'matched',code:textLimit(f.code,35),description:textLimit(f.description,250),
   jurisdiction:textLimit(f.jurisdiction,80),sourceUpdated:textLimit(data.updated_at,60)
  }:{state:'not_mapped',code:'',description:'',jurisdiction:'',sourceUpdated:textLimit(data.updated_at,60)};
  zoningError='';persist();render();
 }catch(err){
  zoningError=String(err.message||err);notice='Zoning lookup unavailable; your parcel notes are unaffected.';
  render();
 }
}
function openMap(apn){
 const e=saved.get(apn);if(!e)return;
 if(!e.point){notice='No mapped coordinates saved for '+apn;message();return;}
 close();
 window.smallBakoSearchNavigate?.({lat:e.point[0],lon:e.point[1],zoom:2.35,suppressInfo:true});
 if(!window.smallBakoPropertyState?.()?.enabled)document.getElementById('propertyExplorerToggle')?.click();
 if(window.SmallBakoPropertyExplorer?.showApn(apn))return;
 window.addEventListener('small-bako-parcels-ready',()=>window.SmallBakoPropertyExplorer?.showApn(apn),{once:true});
}
function csvSafe(value){
 let s=String(value??'');
 // Guard spreadsheet software against user-typed formula injection.
 if(/^\s*[=+\-@]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
function download(filename,mime,content){
 const blob=new Blob([content],{type:mime});
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');link.href=url;link.download=filename;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function rows(){
 return [...saved.values()].sort((a,b)=>a.apn.localeCompare(b.apn));
}
function exportCSV(){
 const headers=['APN','Site address','Approx sq ft','No mapped building (unverified)','Stage',
  'Owner research status (user entered)','Owner research notes','Deal notes','Target offer',
  'Estimated resale','Sampled zoning code','Zoning description','Saved at','Updated at'];
 const values=rows().map(e=>[
  // Leading apostrophe keeps eight-digit APNs as text in common spreadsheet apps.
  "'"+e.apn,e.address,e.approx_sqft??'',e.has_mapped_building===false?'Yes':
  e.has_mapped_building===true?'No':'Unknown',e.stage,e.ownerStatus,e.ownerNotes,
  e.dealNotes,e.targetOffer??'',e.resale??'',e.zone?.code||'',e.zone?.description||'',
  e.savedAt,e.updatedAt
 ]);
 download('small-bako-watchlist.csv','text/csv;charset=utf-8',String.fromCharCode(0xfeff)+
  [headers,...values].map(r=>r.map(csvSafe).join(',')).join('\r\n')+'\r\n');
 notice='CSV exported. Use JSON backup to preserve APN formatting and full data.';message();
}
function exportJSON(){
 download('small-bako-watchlist.json','application/json;charset=utf-8',
  JSON.stringify({format:'small-bako-watchlist',version:1,exportedAt:new Date().toISOString(),
   items:rows()},null,2));
 notice='JSON backup exported to your device.';message();
}
async function importJSON(event){
 const file=event.target.files?.[0];event.target.value='';
 if(!file)return;
 if(file.size>3_000_000){notice='Backup exceeds the 3 MB import limit.';message();return;}
 try{
  const raw=JSON.parse(await file.text());
  if(raw?.format!=='small-bako-watchlist'||raw.version!==1||!Array.isArray(raw.items))
   throw Error('Not a Small Bako watchlist backup');
  if(raw.items.length>500)throw Error('Too many entries (max 500)');
  const incoming=raw.items.map(sanitize);
  if(incoming.some(x=>!x))throw Error('Backup contains invalid parcel records');
  if(new Set([...saved.keys(),...incoming.map(x=>x.apn)]).size>500)
   throw Error('Import would exceed 500 saved APNs; existing notes left untouched');
  const overlap=incoming.filter(x=>saved.has(x.apn)).length;
  if(overlap&&!confirm('Import will replace research notes for '+overlap+' already saved APNs. Continue?'))return;
  for(const e of incoming)saved.set(e.apn,e);
  editing=null;editor.hidden=true;persist();notice='Imported '+incoming.length+' parcel records';render();
 }catch(err){notice='Import failed: '+String(err.message||err);message();}
}
toggle.addEventListener('click',()=>panel.hidden?open():close());
closeButton?.addEventListener('click',close);
editor.addEventListener('submit',saveEditor);
removeButton?.addEventListener('click',()=>{if(editing&&confirm('Remove APN '+editing+' from watchlist?'))remove(editing);});
refreshZone?.addEventListener('click',()=>{if(editing)ensureZoning(editing);});
csvButton?.addEventListener('click',exportCSV);
backupButton?.addEventListener('click',exportJSON);
importInput?.addEventListener('change',importJSON);
window.SmallBakoWatchlist={appendSaveButton,add,has:apn=>saved.has(apn),open,close,openMap};
window.smallBakoWatchlistState=()=>({
 count:saved.size,open:!panel.hidden,editing,storageOK,
 apns:[...saved.keys()].sort(),sampledZoningCount:[...saved.values()].filter(e=>!!e.zone).length
});
render();
})();
