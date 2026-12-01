/* Small Bako building model v2.
 * The footprint geometry comes from OSM ways. Height / roof fields preserve
 * whether they are actually mapped or only an approximate visual estimate.
 * No imagery is copied or derived from Google Map Tiles.
 */
(function(root){
'use strict';
const bounded=(x,a,b)=>Math.max(a,Math.min(b,x));
const materials={brick:'#ba846f',concrete:'#c9c7bd',glass:'#8dafb5',steel:'#adb6b5',metal:'#a8b4b3',stone:'#d0c5b2',sandstone:'#d4b99a',stucco:'#ddd1be',plaster:'#e8dcca',wood:'#b59b80',timber:'#b59b80',tiles:'#bda58d',tile:'#bda58d',slate:'#88919a',asphalt:'#858b8e'};
const named={white:'#f5f1e8',beige:'#d8cab8',cream:'#efe0c7',ivory:'#eee9da',brown:'#987962',grey:'#a9ada9',gray:'#a9ada9',red:'#c47761',yellow:'#e7c789',black:'#4d575a',blue:'#8baebc',green:'#91a28c',orange:'#d3a17b'};
function distance(v){
 if(typeof v!=='string'&&typeof v!=='number')return null;
 const str=String(v).trim().toLowerCase();
 const match=str.match(/^(\d+(?:\.\d+)?)\s*(m|metres?|meters?|ft|feet|foot|'|cm)?$/);
 if(!match)return null;
 const n=Number(match[1]);
 const factor=match[2]==='ft'||match[2]==='feet'||match[2]==='foot'||match[2]==="'"?.3048:match[2]==='cm'?.01:1;
 return Number.isFinite(n)&&n>0&&n<1500?n*factor:null;
}
function levels(v){
 if(v==null||v==='')return null;
 const n=Number(String(v).trim());
 return Number.isFinite(n)&&n>0&&n<=80?n:null;
}
function color(tag,fallback,material){
 if(typeof tag==='string'){
  const v=tag.trim().toLowerCase();
  if(/^#[0-9a-f]{3}$/.test(v))return '#'+[v[1],v[2],v[3]].map(x=>x+x).join('');
  if(/^#[0-9a-f]{6}$/.test(v))return v;
  if(named[v])return named[v];
 }
 return materials[String(material||'').toLowerCase()]||fallback;
}
function cleanPolygon(points){
 const out=[];
 for(const p of points||[]){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
  const q=out[out.length-1];
  if(!q||Math.hypot(q.x-p.x,q.z-p.z)>.03)out.push(p);
 }
 if(out.length>1&&Math.hypot(out[0].x-out[out.length-1].x,out[0].z-out[out.length-1].z)<.03)out.pop();
 return out;
}
function footprint(points){
 let doubledArea=0,cx=0,cz=0;
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],cross=a.x*b.z-b.x*a.z;
  doubledArea+=cross;cx+=(a.x+b.x)*cross;cz+=(a.z+b.z)*cross;
 }
 if(Math.abs(doubledArea)<.01){
  return {area:0,cx:points.reduce((v,p)=>v+p.x,0)/points.length,cz:points.reduce((v,p)=>v+p.z,0)/points.length};
 }
 return {area:Math.abs(doubledArea)/2,cx:cx/(3*doubledArea),cz:cz/(3*doubledArea)};
}
function category(id,t){
 if(id===59516616)return 'landmark';
 if(id===59480517)return 'hotel';
 const b=String(t.building||'').toLowerCase(),a=String(t.amenity||'').toLowerCase();
 if(b==='parking'||a==='parking')return 'parking';
 if(b==='roof')return 'canopy';
 if(['church','cathedral','chapel','mosque','temple'].includes(b)||a==='place_of_worship')return 'church';
 if(['courthouse','townhall','fire_station','community_centre'].includes(a)||['school','university','hospital','civic','public'].includes(b))return 'civic';
 if(['house','detached','residential','apartments','terrace','semidetached_house','bungalow'].includes(b))return 'residential';
 if(['industrial','warehouse','hangar','manufacture','factory'].includes(b))return 'industrial';
 if(['retail','supermarket','commercial','kiosk'].includes(b)||t.shop||['restaurant','cafe','bank','bar','fast_food'].includes(a))return 'storefront';
 if(b==='hotel')return 'hotel';
 if(b==='office'||t.office)return 'office';
 if(b==='garage'||b==='garages'||b==='shed')return 'outbuilding';
 return 'generic';
}
const hues={
 landmark:['#eee0ca','#cdb5a4'],
 hotel:['#f0e9dd','#b5b5a9'],
 parking:['#b4bab5','#989f9e'],
 canopy:['#c4ccca','#a8afad'],
 church:['#d1b7a4','#cbb5a0'],
 civic:['#d1c7b8','#d8cfb9'],
 residential:['#decbb9','#c5c3b9'],
 industrial:['#b9c3c0','#a7b9ba'],
 storefront:['#d7b8a6','#d5c6ac'],
 office:['#bcc8c6','#b8c8c5'],
 outbuilding:['#bfbba9','#a8ada4'],
 generic:['#d5c6b3','#c8ccbc'],
};
function resolve(id,t,points){
 points=cleanPolygon(points);
 if(points.length<3)return null;
 const f=footprint(points);
 if(!Number.isFinite(f.area)||f.area<3)return null;
 const kind=category(id,t);
 const exact=distance(t.height);
 const floorCount=levels(t['building:levels']);
 const minH=distance(t.min_height)||0;
 const roofShape=String(t['roof:shape']||'flat').toLowerCase();
 const roofHeight=distance(t['roof:height'])??(levels(t['roof:levels'])!==null?levels(t['roof:levels'])*3.1:null);
 let h,source;
 if(exact!==null){h=exact;source='mapped height';}
 else if(floorCount!==null){h=floorCount*3.1+(roofHeight||0);source='mapped floors';}
 else{
  // Conservative fallback; unlike the old implementation, no random
  // tall towers are created from an OSM way ID.
  const defaultHeight={
   landmark:10,hotel:26,parking:10,canopy:3.3,church:10,civic:9,
   residential:6.7,industrial:6.5,storefront:5.2,office:9,
   outbuilding:3.3,generic:5.5
  };
  h=defaultHeight[kind];
  if(kind==='generic'&&f.area>2500)h=8;
  source='illustrative estimate';
 }
 h=bounded(h,2.3,150);
 const realHeight=source==='mapped height';
 // Don't accidentally turn roof height into a second building; height
 // is total height, including any roof when explicitly mapped.
 const roofRise=['gabled','hipped','pyramidal','half-hipped'].includes(roofShape)&&points.length===4?
   bounded(roofHeight||Math.min(Math.sqrt(f.area)*.20,3.5),.5,Math.max(.5,h*.45)):0;
 const paint=hues[kind]||hues.generic;
 const walls=color(t['building:colour']||t['building:color'],paint[0],t['building:material']);
 const roof=color(t['roof:colour']||t['roof:color'],paint[1],t['roof:material']);
 return {
  id,points,cx:f.cx,cz:f.cz,area:f.area,h,
  floorCount,roofShape,roofRise,roofOrientation:String(t['roof:orientation']||'along').toLowerCase(),
  baseHeight:Math.min(minH,h-1),kind,wall:walls,roof,
  name:t.name||'Mapped building',
  heightSource:source,heightTagged:realHeight,roofTagged:!!t['roof:shape'],
  wallTagged:!!(t['building:colour']||t['building:color']||t['building:material']),
  roofColourTagged:!!(t['roof:colour']||t['roof:color']||t['roof:material'])
 };
}
const api={distance,levels,color,cleanPolygon,footprint,category,resolve};
root.SmallBakoBuildingModel=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
