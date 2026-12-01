/* True property facts for a mapped *building* from the City of Bakersfield's
 * public Kern-assigned APN parcel layer. No owner names, mailing addresses,
 * deeds, tax values or owner guesses are embedded in the public mini map.
 */
(()=>{
'use strict';
const FILE='./data/building-parcels.json';
const COUNTY='https://www.kerncounty.com/government/departments/assessor-recorder/property/assessor-property-search';
const CITY='https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1';
let dataset=null,pending=null,shownId=null,found=0,lastCount=0;
const moneylessNumber=n=>Number.isFinite(n)?new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(n):null;
function link(label,url){
 const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;
 return a;
}
async function load(){
 if(dataset)return dataset;
 if(pending)return pending;
 pending=(async()=>{
  const response=await fetch(FILE,{cache:'default'});
  if(!response.ok)throw Error('Property APN snapshot unavailable (HTTP '+response.status+')');
  const d=await response.json();
  if(!d||!d.records||!Number.isInteger(d.matched_buildings)||d.matched_buildings<200||
     !String(d.source_url||'').startsWith('https://gis.bakersfieldcity.us/'))
   throw Error('Official parcel snapshot is incomplete');
  dataset=d;
  return dataset;
 })();
 try{return await pending;}
 finally{pending=null;}
}
function row(container,heading,content){
 const r=document.createElement('div');r.className='propertyRow';
 const name=document.createElement('span');name.className='propertyField';name.textContent=heading;
 const detail=document.createElement('strong');detail.textContent=content;
 r.append(name,detail);container.append(r);
}
async function show(buildingId,parent){
 if(!parent)return;
 const id=String(buildingId);
 shownId=id;
 const section=document.createElement('section');
 section.className='parcelFacts';section.id='propertyInfo';
 const title=document.createElement('strong');title.textContent='🏠 Property & parcel facts';
 const status=document.createElement('div');status.className='parcelMessage';status.textContent='Checking official parcel polygons…';
 section.append(title,status);
 parent.append(section);
 const safe=()=>shownId===id&&section.isConnected;
 try{
  const data=await load();
  if(!safe())return;
  status.remove();
  const match=data.records[id]||data.records['-'+id]; // City GIS synthetic building IDs are positive on canvas, negative in source
  found=match?1:0;lastCount=match?.parcels?.length||0;
  if(!match){
   const note=document.createElement('div');note.className='parcelMessage';
   note.textContent='No confident parcel match for this particular building. Its footprint could cross lot lines or differ from the assessor map.';
   section.append(note);
  }else{
   const detail=document.createElement('div');detail.className='parcelMessage';
   detail.textContent=match.association==='multiple_parcels'
    ?'This building overlaps multiple assessed land parcels — no single parcel owner can be inferred.'
    :'Building footprint overlaps one assessed land parcel; this does not identify the building owner or tenants.';
   section.append(detail);
   for(const parcel of match.parcels.slice(0,4)){
    if(!/^\d{8}$/.test(parcel.apn))continue;
    const block=document.createElement('div');block.className='parcelEntry';
    row(block,'Kern APN',parcel.apn);
    const sqft=moneylessNumber(parcel.approx_sqft);
    if(sqft)row(block,'Approx. lot area',sqft+' sq ft (map estimate)');
    if(parcel.address)row(block,'Mapped parcel address',String(parcel.address).slice(0,70));
    row(block,'Building / parcel overlap',parcel.overlap_pct+'% of building');
    const copy=document.createElement('button');
    copy.type='button';copy.className='parcelCopy';
    copy.textContent='Copy APN';copy.title='Copy '+parcel.apn+' for the Kern County assessor search';
    copy.addEventListener('click',()=>{
     if(navigator.clipboard?.writeText){
      navigator.clipboard.writeText(parcel.apn).then(()=>{copy.textContent='APN copied';},()=>{copy.textContent='Select APN above';});
     }else copy.textContent='Select APN above';
    });
    block.append(copy);section.append(block);
   }
  }
  const ownership=document.createElement('p');ownership.className='parcelNotice';
  ownership.textContent='Owner name: not available from this public city parcel layer. APN is a land-parcel ID, not proof of title. Always verify the current owner through official assessor/title records.';
  section.append(ownership);
  const resources=document.createElement('div');resources.className='propertyLinks';
  resources.append(link('Kern County property search',COUNTY),link('City parcel GIS source',CITY));
  section.append(resources);
  const updated=document.createElement('small');
  updated.className='parcelNotice';updated.textContent='GIS snapshot '+String(data.as_of||'').slice(0,10)+
   ' · No owner or private mailing information stored in Small Bako.';
  section.append(updated);
 }catch(error){
  if(!safe())return;
  found=0;lastCount=0;
  status.textContent='Parcel lookup currently unavailable; see official county records instead.';
  section.append(link('Search Kern County property records',COUNTY));
  console.warn('Small Bako parcel facts:',error.message);
 }
}
window.SmallBakoParcelInfo={show};
window.smallBakoParcelState=()=>({loaded:!!dataset,matchedBuildings:dataset?.matched_buildings||0,
 selectedBuildingId:shownId,selectedMatch:!!found,selectedParcels:lastCount,
 noOwnerData:true,source:dataset?.source_url||null});
})();
