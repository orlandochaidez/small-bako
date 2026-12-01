/* Small Bako OSM street model.
 * OSM roads are mapped centerlines, not surveyed pavement edges.
 * Widths are tagged values, lane-based estimates, or illustration defaults.
 */
(function(root){
'use strict';
const kindWidths={motorway:24,trunk:20,primary:16,secondary:13,tertiary:11,residential:8.5,unclassified:8,living_street:5,service:4.4,pedestrian:4};
const roadColors={primary:'#687b7a',secondary:'#73817f',tertiary:'#798783',residential:'#88938b',unclassified:'#88938b',living_street:'#969f94',service:'#a1a99f',pedestrian:'#c5bda5'};
function widthMeters(raw){
 if(raw===undefined||raw===null)return null;
 const match=String(raw).trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(m|metres?|meters?|ft|feet|foot|')?$/);
 if(!match)return null;
 const value=Number(match[1])*(["ft","feet","foot","'"].includes(match[2])?.3048:1);
 return Number.isFinite(value)&&value>=1&&value<=60?value:null;
}
function parseLaneCount(raw){
 if(raw===undefined||raw===null)return null;
 const value=Number(String(raw).trim());
 return Number.isInteger(value)&&value>=1&&value<=10?value:null;
}
function resolve(tags,points,id){
 if(!tags?.highway||!Array.isArray(points)||points.length<2)return null;
 const kind=String(tags.highway);
 const exact=widthMeters(tags.width);
 const lanes=parseLaneCount(tags.lanes);
 let width,source;
 if(exact!==null){width=exact;source='OSM width tag';}
 else if(lanes!==null){width=Math.max(kindWidths[kind]||4.5,lanes*3.2);source='OSM lane-count estimate';}
 else{width=kindWidths[kind]||7;source='illustrative width';}
 const name=String(tags.name||tags['official_name']||tags.ref||'').trim();
 const access=String(tags.access||tags.motor_vehicle||'').toLowerCase();
 const service=String(tags.service||'').toLowerCase();
 const landuse=kind==='service'&&['alley','driveway','parking_aisle'].includes(service);
 return {
  id, p:points, w:Math.max(2.5,Math.min(40,width)),name,kind,
  widthSource:source,lanes,taggedWidth:exact,
  oneWay:['yes','true','1','-1'].includes(String(tags.oneway||'').toLowerCase()),
  oneWayDirection:String(tags.oneway||'')==='-1'?-1:1,
  access,service,
  color:kind==='service'&&landuse?'#a6ab9e':roadColors[kind]||'#87908b'
 };
}
const api={widthMeters,parseLaneCount,resolve};
root.SmallBakoStreetModel=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
