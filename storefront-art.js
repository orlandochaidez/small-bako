/* Small Bako illustrated storefront cards — original Canvas artwork.
 * Place names and ground anchors come from the attributed OSM/Overture dataset.
 * A footprint is only treated as a matched building when its OSM way ID or
 * mapped name matches the place. No facade, logo, or opening status is verified.
 */
(function(root){
'use strict';
const palettes={
 food:{wall:'#f2d5b4',roof:'#9e534b',awning:'#c86f54',ink:'#703f38',emblem:'🍽️'},
 shops:{wall:'#d8d8c0',roof:'#536e7d',awning:'#668c8d',ink:'#365c66',emblem:'🛍️'},
 services:{wall:'#d4ddd3',roof:'#597b76',awning:'#6c9b8e',ink:'#385a54',emblem:'🔧'},
 lodging:{wall:'#f1dfc6',roof:'#756095',awning:'#9882ab',ink:'#5b4b73',emblem:'🏨'},
 culture:{wall:'#efd3d9',roof:'#925b79',awning:'#b57c95',ink:'#693d59',emblem:'🎭'},
 civic:{wall:'#d8e1ce',roof:'#648272',awning:'#88a28b',ink:'#46614e',emblem:'🏛️'}
};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function normalizeName(name){
 return String(name||'').toLowerCase().replace(/^the\s+/,'').replace(/[^a-z0-9]+/g,'');
}
function groundCoords(p){
 return {x:(p.lon+119.0192)*111320*Math.cos(35.3741*Math.PI/180),
         z:-(p.lat-35.3741)*111132};
}
const footprintIndex=new WeakMap();
function buildingMatch(place,buildings){
 if(!Array.isArray(buildings))return null;
 let index=footprintIndex.get(buildings);
 if(!index){
  const ids=new Map(),names=new Map();
  for(const b of buildings){
   if(!b||!Array.isArray(b.points)||!Number.isFinite(b.cx)||!Number.isFinite(b.cz))continue;
   ids.set(b.id,b);
   const key=normalizeName(b.name);
   if(key.length>=4){
    if(!names.has(key))names.set(key,[]);
    names.get(key).push(b);
   }
  }
  index={ids,names};
  footprintIndex.set(buildings,index);
 }
 if(place.osm_type==='way'){
  const exact=index.ids.get(Number(place.osm_id));
  if(exact)return exact;
 }
 const key=normalizeName(place.name);
 if(key.length<4)return null;
 const matching=index.names.get(key);
 if(!matching?.length)return null;
 const pp=groundCoords(place);
 return matching.find(b=>Math.hypot(pp.x-b.cx,pp.z-b.cz)<65)||null;
}
function signEligible(place,zoom){
 if(!place||!palettes[place.category])return false;
 if(place.category==='civic')return false;
 if(place.source==='overture'&&!(Number.isFinite(place.confidence)&&place.confidence>=(zoom>=2.8?.95:.97)))return false;
 return zoom>=1.45;
}
function priority(p,zoom,saved,selected){
 let score=0;
 if(selected&&selected(p))score+=10000;
 if(saved&&saved(p))score+=1700;
 if(p.source!=='overture')score+=650;
 if(p.category==='food')score+=490;
 if(p.category==='shops')score+=400;
 if(p.category==='lodging')score+=420;
 if(p.category==='culture')score+=90;
 if(p.category==='services')score-=zoom<2.25?850:210;
 return score;
}
function rectOverlaps(a,b,pad=8){
 return a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y;
}
function layout(pins,view,viewport,options={}){
 if(!view?.ready||view.zoom<1.45)return [];
 const candidates=pins.filter(hit=>!hit.place?.__cluster&&signEligible(hit.place,view.zoom))
  .map(hit=>({hit,building:buildingMatch(hit.place,view.buildings)}))
  .sort((a,b)=>{
   const ap=priority(a.hit.place,view.zoom,options.saved,options.selected);
   const bp=priority(b.hit.place,view.zoom,options.saved,options.selected);
   return bp-ap||Math.hypot(a.hit.x-viewport.width*.48,a.hit.y-viewport.height*.5)
                   -Math.hypot(b.hit.x-viewport.width*.48,b.hit.y-viewport.height*.5);
  });
 const placed=[],usedBuildings=new Set();
 const maxSigns=viewport.width<700?7:16;
 for(const item of candidates){
  if(placed.length>=maxSigns)break;
  const p=item.hit.place;
  if(item.building&&usedBuildings.has(item.building.id))continue;
  const anchor=item.building
   ?view.project(item.building.cx,item.building.cz,Math.min(item.building.h*.6,15))
   :{x:item.hit.x,y:item.hit.y};
  if(!anchor||!Number.isFinite(anchor.x)||!Number.isFinite(anchor.y))continue;
  const w=clamp(93+Math.min(p.name.length,19)*2.4,104,154);
  const h=view.zoom>2.6?76:67;
  const directions=[-1,1];
  let chosen=null;
  for(const direction of directions){
   const x=clamp(anchor.x-w*.5+(direction===1?16:-16),5,viewport.width-w-5);
   const y=anchor.y-h-25;
   const candidate={x,y,w,h};
   if(y<72||y+h>viewport.height-75)continue;
   if(viewport.width>=700&&x>viewport.width-340&&y<390)continue;
   if(viewport.width<700&&x>viewport.width-285&&y<310)continue;
   if(x<375&&y<145&&viewport.width>=700)continue;
   if(placed.some(q=>rectOverlaps(q.box,candidate,10)))continue;
   chosen=candidate;break;
  }
  if(!chosen)continue;
  placed.push({place:p,pin:item.hit,building:item.building,anchor,box:chosen});
  if(item.building)usedBuildings.add(item.building.id);
 }
 return placed;
}
function rounded(ctx,x,y,w,h,r){
 const radius=Math.min(r,w*.5,h*.5);
 ctx.beginPath();ctx.moveTo(x+radius,y);
 ctx.lineTo(x+w-radius,y);ctx.quadraticCurveTo(x+w,y,x+w,y+radius);
 ctx.lineTo(x+w,y+h-radius);ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);
 ctx.lineTo(x+radius,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-radius);
 ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.closePath();
}
function textLines(ctx,name,maxWidth,maxLines=2){
 const words=String(name||'').trim().split(/\s+/).filter(Boolean);
 if(!words.length)return [''];
 const out=[];let line='';
 for(const word of words){
  const attempt=line?line+' '+word:word;
  if(ctx.measureText(attempt).width>maxWidth&&line){out.push(line);line=word;}
  else line=attempt;
 }
 if(line)out.push(line);
 if(out.length>maxLines){
  const joined=out.slice(maxLines-1).join(' ');
  out[maxLines-1]=joined;out.length=maxLines;
 }
 for(let i=0;i<out.length;i++){
  while(out[i].length>3&&ctx.measureText(out[i]).width>maxWidth)out[i]=out[i].slice(0,-2)+'…';
 }
 return out;
}
function paint(ctx,sign,active=false){
 const p=sign.place,style=palettes[p.category]||palettes.services;
 const {x,y,w,h}=sign.box,cx=x+w*.5;
 ctx.save();
 // A thin tether keeps the illustration explicitly attached to the *mapped pin*.
 ctx.strokeStyle=style.roof+'aa';ctx.lineWidth=1.2;
 ctx.setLineDash([3,3]);
 ctx.beginPath();ctx.moveTo(sign.pin.x,sign.pin.y);ctx.lineTo(cx,y+h-1);ctx.stroke();
 ctx.setLineDash([]);
 ctx.shadowColor='#273b3750';ctx.shadowBlur=active?13:8;ctx.shadowOffsetY=4;
 rounded(ctx,x,y,w,h,6);ctx.fillStyle=style.wall;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
 ctx.strokeStyle=active?'#df9f40':'#6e837b';ctx.lineWidth=active?2.5:1;ctx.stroke();
 // An original category-colored shopfront with tiny windows and a painted door.
 ctx.fillStyle=style.roof;rounded(ctx,x+1,y+1,w-2,33,5);ctx.fill();
 ctx.fillStyle='#fff5db';ctx.fillRect(x+8,y+36,w-16,21);
 const count=6,unit=(w-15)/count;
 for(let i=0;i<count;i++){
  ctx.fillStyle=i%2===0?style.awning:'#fff3dc';
  ctx.beginPath();ctx.moveTo(x+7+i*unit,y+34);
  ctx.lineTo(x+7+(i+1)*unit,y+34);
  ctx.lineTo(x+7+(i+1)*unit,y+43);
  ctx.lineTo(x+7+i*unit,y+43);ctx.closePath();ctx.fill();
 }
 ctx.fillStyle='#a6c7cc';ctx.fillRect(x+10,y+46,w*.31,12);
 ctx.fillRect(x+w*.60,y+46,w*.27,12);
 ctx.fillStyle='#537681';ctx.fillRect(x+w*.46,y+45,w*.105,18);
 ctx.strokeStyle='#f8f1dc';ctx.lineWidth=.8;
 ctx.strokeRect(x+10.5,y+46.5,w*.31-1,11);
 ctx.strokeRect(x+w*.60+.5,y+46.5,w*.27-1,11);
 // Sign lettering is a mapped place name, not a claim of its actual branding.
 ctx.fillStyle='#fff8e9';ctx.font='700 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 const rows=textLines(ctx,p.name,w-14,2);
 rows.forEach((line,i)=>ctx.fillText(line,cx,y+(rows.length===1?17:12+i*12)));
 // Every drawing is explicitly labeled as a map illustration.
 ctx.fillStyle=style.ink;ctx.font='600 8px system-ui';
 ctx.fillText(sign.building?'BUILDING NAME MATCH · ART':'MAPPED POINT · ART',cx,y+h-6);
 ctx.restore();
}
function paintAll(ctx,signs,selected){
 for(const sign of signs)paint(ctx,sign,!!(selected&&selected(sign.place)));
}
function hitTest(signs,x,y){
 for(let i=signs.length-1;i>=0;i--){
  const q=signs[i],b=q.box;
  if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return q.place;
 }
 return null;
}
const api={buildingMatch,signEligible,layout,paintAll,hitTest,normalizeName};
root.SmallBakoStorefrontArt=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
