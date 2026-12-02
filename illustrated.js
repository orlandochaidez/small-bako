/* Small Bako illustrated map v2.0. Real OSM polygons and attributed 3D tags; unknown details remain illustrative. */
(()=>{
'use strict';
const canvas=document.getElementById('map'),ctx=canvas.getContext('2d',{alpha:false});
const status=document.getElementById('status'),info=document.getElementById('info');
const origin={lat:35.3741,lon:-119.0192};
const lonScale=111320*Math.cos(origin.lat*Math.PI/180),latScale=111132;
const palette=['#e8bda1','#e0d6b1','#a9c8be','#edc8b9','#cbd8ac','#e7d8be','#d2b6a5','#a6c6c5'];
const roofs=['#e7dfc8','#d8c5b2','#bfcfca','#e2c9ab','#c5c9bc','#dbd7c2'];
const buildingModel=window.SmallBakoBuildingModel;
const streetModel=window.SmallBakoStreetModel;
const view={x:0,z:0,zoom:0.78},camera={offsetX:0,offsetY:0};
let width=0,height=0,pixelRatio=1,roads=[],buildings=[],orderedBuildings=[],fox=null,needsDraw=true;
let renderQueued=false,lastFrameAt=0,interactionUntil=0,settleTimer=0,fastFrame=false;
let visibleBuildings=0,visibleRoads=0,renderCount=0,fastRenderCount=0,paintMs=0;
let inspectingStreets=false,selectedRoad=null,cityBuildingCount=0,smoothSearchToken=0;
// A validated WebP tile atlas accelerates zoomed-out browsing of the *whole*
// mapped Downtown -> Brundage corridor. The exact OSM vectors remain available
// immediately as fallback and at close zoom for crisp geometry and Street Check.
const USE_BAKED_TILES=true;
const TILE_VERSION=5,TILE_SIZE=768,TILE_COLS=10,TILE_ROWS=7,BAKE_ZOOM=1.6;
const TILE_ZOOM_LIMIT=BAKE_ZOOM*1.08,TILE_CACHE_LIMIT=26,TILE_CONCURRENT_LOADS=5;
const tileImages=new Map(),tilePending=new Set(),tileFailed=new Set();
let tilesAvailable=false,tileInFlight=0,tileRequests=0,tileFrames=0,tileFallbackFrames=0;
let tileMode='vector',activeTiles=0,tileBuild='',tileManifest=null;
const toWorld=p=>({x:(p.lon-origin.lon)*lonScale,z:-(p.lat-origin.lat)*latScale});
const iso=(x,z,h=0)=>({x:(x-z)*0.70710678,y:(x+z)*0.40824829-h*0.82});
function screen(x,z,h=0){const p=iso(x-view.x,z-view.z,h);return {x:width/2+camera.offsetX+p.x*view.zoom,y:height/2+camera.offsetY+p.y*view.zoom};}
function resize(){
 pixelRatio=Math.min(window.devicePixelRatio||1,1.5);
 width=innerWidth;height=innerHeight;
 canvas.width=Math.round(width*pixelRatio);canvas.height=Math.round(height*pixelRatio);
 canvas.style.width=width+'px';canvas.style.height=height+'px';
 ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);needsDraw=true;
}
function isoBounds(points,h=0){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const p of points){
  const x=(p.x-p.z)*.70710678,y=(p.x+p.z)*.40824829;
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y-h*.82);bottom=Math.max(bottom,y);
 }
 return {left,right,top,bottom};
}
function isVisible(bounds,originX,originY,margin=70){
 if(!bounds)return true;
 const zoom=view.zoom;
 return originX+bounds.right*zoom>=-margin&&originX+bounds.left*zoom<=width+margin&&
  originY+bounds.bottom*zoom>=-margin&&originY+bounds.top*zoom<=height+margin;
}
function navigate(){
 smoothSearchToken++;
 interactionUntil=performance.now()+165;
 clearTimeout(settleTimer);
 settleTimer=setTimeout(()=>{if(performance.now()>=interactionUntil)update();},185);
}
function shape(points,h=0){if(!points.length)return;const p=screen(points[0].x,points[0].z,h);ctx.moveTo(p.x,p.y);for(let i=1;i<points.length;i++){const q=screen(points[i].x,points[i].z,h);ctx.lineTo(q.x,q.y);}ctx.closePath();}
function polygon(points,fill,stroke,weight=1){ctx.beginPath();shape(points);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}}
function route(points,w,fill){if(points.length<2)return;ctx.beginPath();const p=screen(points[0].x,points[0].z);ctx.moveTo(p.x,p.y);for(let i=1;i<points.length;i++){const q=screen(points[i].x,points[i].z);ctx.lineTo(q.x,q.y);}ctx.lineWidth=Math.max(1,w*view.zoom);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=fill;ctx.stroke();}
function palm(x,z,variant=0){
 const base=screen(x,z),tip=screen(x,z,7+variant%4),size=Math.max(1.7,view.zoom*3.8);
 ctx.strokeStyle='#806b50';ctx.lineWidth=Math.max(1.2,view.zoom*1.75);ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(base.x,base.y);ctx.quadraticCurveTo((base.x+tip.x)/2+2*view.zoom,(base.y+tip.y)/2,tip.x,tip.y);ctx.stroke();
 const greens=['#5e9a76','#79ad76','#448a71'];
 ctx.lineCap='round';
 for(let j=0;j<6;j++){
   const angle=j*Math.PI/3+(variant%5)*.18;
   const reach=size*(1.2+(j%2)*.24);
   ctx.beginPath();ctx.moveTo(tip.x,tip.y);
   ctx.quadraticCurveTo(tip.x+Math.cos(angle)*reach*.5,tip.y+Math.sin(angle)*reach*.12,tip.x+Math.cos(angle)*reach,tip.y+Math.sin(angle)*reach*.62+size*.24);
   ctx.strokeStyle=greens[(j+variant)%greens.length];ctx.lineWidth=Math.max(1.5,view.zoom*2.2);ctx.stroke();
 }
}
function parkedCar(x,z,angle,variant=0){
 const p=screen(x,z),len=Math.max(3,view.zoom*4.3),w=Math.max(2,view.zoom*2.3);
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
 ctx.fillStyle='#4d575840';ctx.fillRect(-len/2+1,1,w*1.4,len*1.4);
 ctx.fillStyle=['#eead76','#f4e7ce','#9bbcc1','#ce8580'][variant%4];
 ctx.strokeStyle='#6e766a';ctx.lineWidth=.8;ctx.fillRect(-w/2,-len/2,w,len);ctx.strokeRect(-w/2,-len/2,w,len);
 ctx.fillStyle='#6c9299';ctx.fillRect(-w*.36,-len*.18,w*.72,len*.25);
 ctx.restore();
}
function streetLife(list){
 // Decorative placements, not a surveyed tree or parking inventory.
 // Stable formulas ensure baked tiles and live render look identical.
 if(view.zoom<.28)return;
 let trees=0,carsDrawn=0;
 for(const r of list){
  const k=r._index;if(['service','pedestrian','living_street'].includes(r.kind))continue;
   for(let i=1;i<r.p.length;i++){
     const a=r.p[i-1],b=r.p[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
     if(len<38)continue;
     const nx=-dz/len,nz=dx/len;
     const steps=Math.min(8,Math.floor(len/35));
     for(let j=1;j<=steps;j++){
       const f=j/(steps+1),x=a.x+dx*f,z=a.z+dz*f;
       const q=screen(x,z);
     if(q.x<-55||q.x>width+55||q.y<-55||q.y>height+55)continue;
     if((k*17+i*11+j)%3===0&&trees<240){
         const side=(k+j)%2?1:-1;
         palm(x+nx*side*(r.w/2+5),z+nz*side*(r.w/2+5),k+j);
         trees++;
       }else if((k*23+i*7+j)%5===0&&carsDrawn<160&&view.zoom>.52){
         const side=(k+i)%2?1:-1;
         parkedCar(x+nx*side*(r.w/2-1.7),z+nz*side*(r.w/2-1.7),Math.atan2(dx-dz,dx+dz),k+j);
         carsDrawn++;
       }
     }
   }
 }
}

function drawStreetLamp(x,z,seed){
 const foot=screen(x,z),top=screen(x,z,8),sc=view.zoom;
 if(foot.x < -30||foot.x>width+30||foot.y < -30||foot.y>height+30)return;
 ctx.save();ctx.lineCap='round';
 ctx.strokeStyle='#586961';ctx.lineWidth=Math.max(1,1.15*sc);
 ctx.beginPath();ctx.moveTo(foot.x,foot.y);ctx.lineTo(top.x,top.y);ctx.lineTo(top.x+3.5*sc,top.y-1.4*sc);ctx.stroke();
 ctx.fillStyle='#fff0c6';ctx.strokeStyle='#886c4d';ctx.lineWidth=.7;
 ctx.beginPath();ctx.ellipse(top.x+4.3*sc,top.y-1.2*sc,Math.max(1.3,1.8*sc),Math.max(.9,1.15*sc),0,0,Math.PI*2);ctx.fill();ctx.stroke();
 if(sc>1.2){ctx.fillStyle='#e5d4a559';ctx.beginPath();ctx.arc(top.x+4.3*sc,top.y-1.2*sc,4*sc,0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
function drawPlanter(x,z,seed){
 const p=screen(x,z),sc=view.zoom;
 if(p.x<-25||p.x>width+25||p.y<-25||p.y>height+25)return;
 ctx.save();ctx.fillStyle='#ae8f72';ctx.strokeStyle='#6d7866';ctx.lineWidth=.8;
 ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(2,3*sc),Math.max(1,1.6*sc),0,0,Math.PI*2);ctx.fill();ctx.stroke();
 const greens=['#4e8e66','#91a96a','#628f79'];ctx.fillStyle=greens[seed%greens.length];
 for(let i=0;i<5;i++){
  const a=i*Math.PI*2/5+seed*.2;
  ctx.beginPath();ctx.ellipse(p.x+Math.cos(a)*2.1*sc,p.y-2.7*sc+Math.sin(a)*1.2*sc,Math.max(1.1,1.7*sc),Math.max(1,1.4*sc),a,0,Math.PI*2);ctx.fill();
 }ctx.restore();
}
function streetFurniture(list){
 // Procedural street furniture follows the mapped roads but is artistic, not surveyed.
 if(view.zoom<.46)return;
 let lamps=0,planters=0;
 for(const r of list){
  const k=r._index;if(['service','pedestrian','living_street'].includes(r.kind))continue;
  for(let i=1;i<r.p.length;i++){
   const a=r.p[i-1],b=r.p[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
   if(length<38)continue;
   const nx=-dz/length,nz=dx/length;
   const count=Math.min(6,Math.floor(length/48));
   for(let j=0;j<count;j++){
    const t=(j+.5)/count,side=(k+i+j)%2?1:-1;
    const x=a.x+dx*t+nx*side*(r.w*.5+5),z=a.z+dz*t+nz*side*(r.w*.5+5);
    const p=screen(x,z);
    if(p.x<-35||p.x>width+35||p.y<-35||p.y>height+35)continue;
    if((k+i+j)%4===0&&lamps<130){drawStreetLamp(x,z,k+j);lamps++;}
    else if((k*2+i+j)%5===0&&planters<90){drawPlanter(x,z,k+i+j);planters++;}
   }
  }
 }
}
function rooftopIllustrations(b){
 // Clipped to each real OSM building footprint so details stay on the roof.
 if(view.zoom<.62)return;
 const z=view.zoom,c=screen(b.cx,b.cz,b.h),variant=b.id%7;
 ctx.save();ctx.beginPath();shape(b.points,b.h);ctx.clip();
 if(variant===0||variant===4){
  // Skylights with illustrated reflective panes.
  for(let i=-1;i<=1;i++){
   const x=c.x+i*7*z,y=c.y+i*2*z;
   ctx.fillStyle='#6c979b';ctx.strokeStyle='#eee7d7';ctx.lineWidth=1*z;
   ctx.beginPath();ctx.moveTo(x-3*z,y);ctx.lineTo(x+2*z,y-2*z);ctx.lineTo(x+5*z,y+1*z);ctx.lineTo(x,y+3*z);ctx.closePath();ctx.fill();ctx.stroke();
   ctx.strokeStyle='#c9e6e5';ctx.lineWidth=.8*z;ctx.beginPath();ctx.moveTo(x,y-.7*z);ctx.lineTo(x+2*z,y+1*z);ctx.stroke();
  }
 }else if(variant===1||variant===5){
  // Solar panels with simple blue cells.
  for(let k=0;k<2;k++){
   const x=c.x+(k*9-6)*z,y=c.y+(k*3-2)*z;
   ctx.fillStyle='#456c7a';ctx.strokeStyle='#b2cbcf';ctx.lineWidth=.9*z;
   ctx.fillRect(x-4*z,y-2*z,8*z,5*z);ctx.strokeRect(x-4*z,y-2*z,8*z,5*z);
   ctx.strokeStyle='#83aaba';for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(x-4*z+i*2*z,y-2*z);ctx.lineTo(x-4*z+i*2*z,y+3*z);ctx.stroke();}
  }
 }else if(variant===2){
  // Pale masonry roof hatch and pipe work.
  ctx.fillStyle='#f2e6cf';ctx.strokeStyle='#a39b8a';ctx.lineWidth=.85*z;
  ctx.fillRect(c.x-4*z,c.y-3*z,8*z,6*z);ctx.strokeRect(c.x-4*z,c.y-3*z,8*z,6*z);
  ctx.strokeStyle='#7e8e88';ctx.beginPath();ctx.moveTo(c.x+4*z,c.y);ctx.lineTo(c.x+9*z,c.y);ctx.lineTo(c.x+9*z,c.y-4*z);ctx.stroke();
 }
 ctx.restore();
}
function paintedWallArt(a,end,b,edgeIndex,zShift){
 if(view.zoom<1||b.kind!=='storefront'||b.id%13!==0||edgeIndex!==0)return;
 const dx=end.x-a.x,dy=end.y-a.y,len=Math.hypot(dx,dy);
 if(len<27||zShift<14)return;
 const mx=a.x+dx*.5,my=a.y+dy*.5-zShift*.52;
 const size=Math.min(13,Math.max(5,5*view.zoom));
 ctx.save();ctx.translate(mx,my);
 // Tiny geometric sun-and-flower mural on selected facades.
 ctx.fillStyle='#f8dfac';ctx.beginPath();ctx.arc(0,0,size*.7,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#bd816e';for(let k=0;k<8;k++){const angle=k*Math.PI/4;ctx.beginPath();ctx.ellipse(Math.cos(angle)*size*.44,Math.sin(angle)*size*.44,size*.3,size*.15,angle,0,Math.PI*2);ctx.fill();}
 ctx.fillStyle='#6c997e';ctx.beginPath();ctx.arc(0,0,size*.25,0,Math.PI*2);ctx.fill();ctx.restore();
}
function storefrontSign(a,end,b,edgeIndex,zShift){
 if(view.zoom<1.05||b.kind!=='storefront'||edgeIndex!==0||b.id%7!==0)return;
 const dx=end.x-a.x,dy=end.y-a.y,len=Math.hypot(dx,dy);
 if(len<35||zShift<12)return;
 const x=a.x+dx*.5,y=a.y+dy*.5-Math.min(zShift*.45,8*view.zoom),sc=view.zoom;
 const names=['CAFE','BOOKS','BAKERY','SHOP','MARKET'];
 const text=names[b.id%names.length];
 ctx.save();ctx.fillStyle='#f5e6c8';ctx.strokeStyle='#9c7167';ctx.lineWidth=.8;
 ctx.font='bold '+Math.max(7,6*sc)+'px system-ui';
 const tw=Math.max(22*sc,ctx.measureText(text).width+8*sc);
 ctx.fillRect(x-tw/2,y-5*sc,tw,9*sc);ctx.strokeRect(x-tw/2,y-5*sc,tw,9*sc);
 ctx.fillStyle='#664f48';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y-.5*sc);ctx.restore();
}
function facadeDetail(a,end,b,edgeIndex,zShift){
 const dx=end.x-a.x,dy=end.y-a.y,length=Math.hypot(dx,dy),zoom=view.zoom;
 if(length<9 || zoom<.38)return;
 const count=Math.min(12,Math.floor(length/Math.max(8,8*zoom)));
 if(count<1)return;
 const lowRise=b.kind==='storefront'||b.kind==='landmark';
 const floors=Math.max(1,Math.min(12,Math.round(b.floorCount||b.h/3.3)));
 const top=zShift;
 // Fine decorative floor trim for historic / commercial buildings.
 if(b.kind==='office'||b.kind==='hotel'||b.kind==='landmark'){
   ctx.strokeStyle=b.kind==='landmark'?'#e7c99a':'#f5ede0a1';
   ctx.lineWidth=Math.max(.7,zoom*.8);
   for(let floor=1;floor<floors;floor++){
     const lift=top*floor/floors;
     if(lift>top-3)return;
     ctx.beginPath();ctx.moveTo(a.x,a.y-lift);ctx.lineTo(end.x,end.y-lift);ctx.stroke();
   }
 }
 if(lowRise&&edgeIndex%2===0&&length>16*zoom){
   // Storefront awning and glass, attached to the ground floor.
   const awningLift=Math.min(top*.48,Math.max(3,3.8*zoom)),awningDepth=2.3*zoom;
   for(let k=0;k<count;k++){
     const f0=(k+.08)/count,f1=(k+.92)/count;
     const x0=a.x+dx*f0,y0=a.y+dy*f0-awningLift;
     const x1=a.x+dx*f1,y1=a.y+dy*f1-awningLift;
     ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.lineTo(x1+awningDepth,y1+awningDepth);ctx.lineTo(x0+awningDepth,y0+awningDepth);ctx.closePath();
     ctx.fillStyle=['#c97061','#f3d7a3','#79a4a0','#8caa84'][(b.id+k)%4];ctx.fill();
     ctx.strokeStyle='#fff0d4a0';ctx.lineWidth=.6;ctx.stroke();
     const mx=a.x+dx*(k+.5)/count,my=a.y+dy*(k+.5)/count;
     ctx.fillStyle='#9bbfc9';ctx.fillRect(mx-1.4*zoom,my-2.1*zoom,2.8*zoom,3.1*zoom);
   }
 }
 if(zShift<8*zoom)return;
 for(let k=0;k<count;k++){
   const t=(k+.5)/count;
   for(let floor=lowRise?2:1;floor<Math.min(floors,9);floor++){
     const lift=top*(floor+.12)/(floors+.2);
     const x=a.x+dx*t,y=a.y+dy*t-lift;
     const ww=Math.max(1.6,Math.min(4.3*zoom,length/(count*2.4))),hh=Math.max(2,zoom*3.1);
     ctx.fillStyle=b.kind==='hotel'?'#739ba0':'#86aab0';
     ctx.fillRect(x-ww/2,y-hh/2,ww,hh);
     ctx.fillStyle='#dbe9d8b8';ctx.fillRect(x-ww/2,y-hh/2,ww,Math.max(.5,hh*.25));
   }
 }
}
function roofDetail(b){
 if(view.zoom<.36)return;
 const center=screen(b.cx,b.cz,b.h),zoom=view.zoom;
 const style=b.id%5;
 ctx.save();
 if(b.kind==='hotel'||style===0){
   // Roof parapet accent, deliberately stylized instead of real architecture survey.
   ctx.beginPath();shape(b.points,b.h+1);
   ctx.strokeStyle=b.kind==='hotel'?'#a87865':'#eee0ca';ctx.lineWidth=Math.max(1,1.6*zoom);ctx.stroke();
 }
 if(style===1||style===3||b.kind==='office'){
   for(let j=0;j<2;j++){
     const x=center.x+(j*9-5)*zoom,y=center.y+(j*3-2)*zoom;
     ctx.fillStyle='#8caaa0';ctx.fillRect(x,y,7*zoom,4*zoom);
     ctx.fillStyle='#bdc8bd';ctx.fillRect(x+1*zoom,y-1.6*zoom,6*zoom,2*zoom);
     ctx.strokeStyle='#75857b';ctx.lineWidth=.65;ctx.strokeRect(x,y,7*zoom,4*zoom);
   }
 }else if(style===2){
   ctx.fillStyle='#e9e1cf';ctx.fillRect(center.x-7*zoom,center.y-4*zoom,12*zoom,6*zoom);
   ctx.strokeStyle='#9b9e91';ctx.lineWidth=zoom;ctx.strokeRect(center.x-7*zoom,center.y-4*zoom,12*zoom,6*zoom);
 }
 ctx.restore();
}
// Art-directed details are placed on actual OSM footprints. Decorations such as
// parking stripes are illustrative, not a verified inventory of individual spaces.
function roofTypeDetail(b){
 if(view.zoom<.48)return;
 const z=view.zoom,c=screen(b.cx,b.cz,b.h);
 if(b.kind==='parking'){
   ctx.save();ctx.beginPath();shape(b.points,b.h);ctx.clip();
   ctx.fillStyle='#9da7a3b8';ctx.fillRect(c.x-160*z,c.y-160*z,320*z,320*z);
   ctx.strokeStyle='#eee9db';ctx.lineWidth=Math.max(.75,.85*z);
   const step=Math.max(7,10*z),range=90*z;
   for(let x=c.x-range;x<c.x+range;x+=step){
     for(const dy of [-18*z,18*z]){
       ctx.beginPath();ctx.moveTo(x,c.y+dy);ctx.lineTo(x+4*z,c.y+dy+5*z);ctx.stroke();
     }
   }
   ctx.strokeStyle='#ddd9cd';ctx.lineWidth=Math.max(1.5,2*z);
   ctx.beginPath();ctx.moveTo(c.x-range,c.y);ctx.lineTo(c.x+range,c.y);ctx.stroke();
   ctx.restore();
 }else if(b.kind==='civic'||b.kind==='church'){
   ctx.save();ctx.beginPath();shape(b.points,b.h);ctx.clip();
   const scale=Math.max(.8,z);
   ctx.fillStyle='#f5edda';ctx.strokeStyle='#b7a38c';ctx.lineWidth=Math.max(.7,z);
   ctx.beginPath();ctx.ellipse(c.x,c.y,5*scale,2.8*scale,-.32,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.restore();
 }
}
function landmarkSign(b){
 if(view.zoom<.42)return;
 const text=b.kind==='landmark'?'FOX THEATER':b.kind==='hotel'?'PADRE HOTEL':null;
 if(!text)return;
 const s=screen(b.cx,b.cz,b.h+(b.kind==='landmark'?6:4)),zoom=view.zoom;
 const boxW=(text.length*7.4+20)*zoom,boxH=19*zoom;
 ctx.save();
 ctx.fillStyle=b.kind==='landmark'?'#fff0cb':'#f4ddc2';
 ctx.strokeStyle=b.kind==='landmark'?'#a65343':'#855b4f';
 ctx.lineWidth=Math.max(1,2*zoom);
 ctx.fillRect(s.x-boxW/2,s.y-boxH/2,boxW,boxH);ctx.strokeRect(s.x-boxW/2,s.y-boxH/2,boxW,boxH);
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='bold '+Math.max(8,10*zoom)+'px system-ui';
 ctx.fillStyle=b.kind==='landmark'?'#7c403b':'#634840';
 ctx.fillText(text,s.x,s.y);ctx.restore();
}
// Geometric roof profiles are used only when an OSM roof:shape is tagged.
// Untagged buildings remain flat roofed to avoid inventing specific structures.
function drawTaggedRoof(b){
 const p=b.points,profile=b.roofShape,rise=b.roofRise;
 const eave=b.h-rise;
 const face=(verts,fill)=>{
  ctx.beginPath();
  verts.forEach((v,i)=>{const q=screen(v.x,v.z,v.h);if(!i)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#5b625773';ctx.lineWidth=Math.max(.6,view.zoom*.9);ctx.stroke();
 };
 const point=(q,h)=>({x:q.x,z:q.z,h});
 const mid=(a,c,h)=>({x:(a.x+c.x)*.5,z:(a.z+c.z)*.5,h});
 if(rise>0&&p.length===4&&profile==='pyramidal'){
  const apex={x:b.cx,z:b.cz,h:b.h};
  for(let i=0;i<4;i++){
   face([point(p[i],eave),point(p[(i+1)%4],eave),apex],
     shade(b.roof,i%2?-.06:.06));
  }
  return;
 }
 if(rise>0&&p.length===4&&['gabled','hipped','half-hipped'].includes(profile)){
  const length0=Math.hypot(p[1].x-p[0].x,p[1].z-p[0].z);
  const length1=Math.hypot(p[2].x-p[1].x,p[2].z-p[1].z);
  const longestEdge0=(length0>=length1)!==(b.roofOrientation==='across');
  const a=longestEdge0?p[0]:p[1], bb=longestEdge0?p[1]:p[2];
  const c=longestEdge0?p[2]:p[3], d=longestEdge0?p[3]:p[0];
  let r0=mid(d,a,b.h),r1=mid(bb,c,b.h);
  if(profile!=='gabled'){
   const move=.18;
   const new0={x:r0.x+(r1.x-r0.x)*move,z:r0.z+(r1.z-r0.z)*move,h:b.h};
   const new1={x:r1.x+(r0.x-r1.x)*move,z:r1.z+(r0.z-r1.z)*move,h:b.h};
   r0=new0;r1=new1;
  }
  face([point(a,eave),point(bb,eave),r1,r0],shade(b.roof,.04));
  face([point(c,eave),point(d,eave),r0,r1],shade(b.roof,-.08));
  face([point(d,eave),point(a,eave),r0],shade(b.roof,-.02));
  face([point(bb,eave),point(c,eave),r1],shade(b.roof,.01));
  return;
 }
 ctx.beginPath();shape(p,b.h);ctx.fillStyle=b.roof;ctx.fill();
 ctx.lineWidth=Math.max(.6,view.zoom*.9);ctx.strokeStyle='#5b625773';ctx.stroke();
}
// Visual landmark art inspired by public architectural photographs, not a
// building survey. Mapped polygons/height provenance remain independent.
function drawLandmarkArchitecture(b){
 if(view.zoom<.57)return;
 const z=view.zoom;
 if(b.kind==='landmark'){
  // Fox Theater's characteristic cream tower, blue cap and red FOX lettering.
  const q=screen(b.cx,b.cz,b.h);
  const tx=q.x-14*z,ty=q.y-2*z;
  ctx.save();
  ctx.fillStyle='#f1e2c9';ctx.strokeStyle='#bca891';ctx.lineWidth=Math.max(1,z*.65);
  ctx.fillRect(tx-6*z,ty-21*z,12*z,21*z);ctx.strokeRect(tx-6*z,ty-21*z,12*z,21*z);
  ctx.fillStyle='#799eaf';ctx.beginPath();
  ctx.ellipse(tx,ty-21*z,6*z,3*z,0,Math.PI,2*Math.PI);ctx.fill();ctx.stroke();
  ctx.fillStyle='#9cb9c5';ctx.fillRect(tx-3*z,ty-19*z,6*z,7*z);
  ctx.fillStyle='#aa4e48';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='900 '+Math.max(7,8*z)+'px system-ui';ctx.fillText('FOX',tx,ty-8*z);
  ctx.fillStyle='#efe5ce';ctx.fillRect(q.x-27*z,q.y+2*z,54*z,6*z);
  ctx.fillStyle='#955c4c';ctx.fillRect(q.x-25*z,q.y+4*z,50*z,1.3*z);
  ctx.restore();
 }else if(b.kind==='hotel'){
  // Padre Hotel's pale multi-floor facade and rooftop letter sign.
  const q=screen(b.cx,b.cz,b.h);
  ctx.save();
  ctx.strokeStyle='#a88d72';ctx.lineWidth=Math.max(.8,1.4*z);
  ctx.beginPath();shape(b.points,b.h+1);ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='bottom';
  ctx.font='800 '+Math.max(9,9*z)+'px system-ui';
  ctx.fillStyle='#a64b48';ctx.fillText('PADRE',q.x,q.y-4*z);
  ctx.font='700 '+Math.max(7,6.5*z)+'px system-ui';ctx.fillText('HOTEL',q.x,q.y+2*z);
  ctx.restore();
 }
}
function building(b){
 const p=b.points;if(p.length<3)return;
 const wallHeight=b.h-(b.roofRise||0);
 const zShift=wallHeight*view.zoom*.82;
 const baseShift=(b.baseHeight||0)*view.zoom*.82;
 // A soft illustrated footprint shadow, independent of any Google 3D imagery.
 const a=screen(p[0].x+3,p[0].z+3);ctx.beginPath();ctx.moveTo(a.x+7,a.y+8);
 for(let i=1;i<p.length;i++){const q=screen(p[i].x+3,p[i].z+3);ctx.lineTo(q.x+7,q.y+8);}
 ctx.closePath();ctx.fillStyle='#56725b22';ctx.fill();
 const sideA=b.color,sideB=b._shade||shade(sideA,-0.15);
 for(let i=0;i<p.length;i++){
   const a=screen(p[i].x,p[i].z),bb=screen(p[(i+1)%p.length].x,p[(i+1)%p.length].z);
   const next=p[(i+1)%p.length];const depth=(next.x-p[i].x)+(next.z-p[i].z);
   ctx.beginPath();ctx.moveTo(a.x,a.y-baseShift);ctx.lineTo(bb.x,bb.y-baseShift);ctx.lineTo(bb.x,bb.y-zShift);ctx.lineTo(a.x,a.y-zShift);ctx.closePath();
   ctx.fillStyle=depth>0?sideA:sideB;ctx.fill();ctx.strokeStyle='#6c736751';ctx.lineWidth=.7;ctx.stroke();
   if(!fastFrame||b.kind==='landmark')facadeDetail(a,bb,b,i,zShift);
   // No invented murals or shop signs on actual mapped buildings.
 }
 drawTaggedRoof(b);
 // Keep mapped parking/civic illustrations. Avoid randomized solar, HVAC,
 // murals, or fabricated businesses when the goal is real-world accuracy.
 if(!fastFrame&&(b.kind==='parking'||b.kind==='civic'||b.kind==='church'))roofTypeDetail(b);
 drawLandmarkArchitecture(b);
}
function shade(hex,amount){const n=parseInt(hex.slice(1),16),part=i=>Math.round(Math.max(0,Math.min(255,((n>>i)&255)*(1+amount))));return '#'+[part(16),part(8),part(0)].map(c=>c.toString(16).padStart(2,'0')).join('');}
// Tile coordinates share the original isometric origin. Drawing from a static
// atlas needs only a few drawImage calls, while all overlays keep projecting
// into their usual accurate OSM screen positions.
function tileViewport(){
 const scale=view.zoom/BAKE_ZOOM,span=TILE_SIZE*scale;
 const shift=iso(-view.x,-view.z);
 const left=width/2+camera.offsetX+shift.x*view.zoom-TILE_COLS*TILE_SIZE*scale/2;
 const top=height/2+camera.offsetY+shift.y*view.zoom-TILE_ROWS*TILE_SIZE*scale/2;
 // Never show an empty edge. The vector renderer handles out-of-atlas views.
 if(left>0||top>0||left+TILE_COLS*span<width||top+TILE_ROWS*span<height)return null;
 const firstCol=Math.max(0,Math.floor((0-left)/span));
 const lastCol=Math.min(TILE_COLS-1,Math.floor((width-.001-left)/span));
 const firstRow=Math.max(0,Math.floor((0-top)/span));
 const lastRow=Math.min(TILE_ROWS-1,Math.floor((height-.001-top)/span));
 const needed=[];
 for(let row=firstRow;row<=lastRow;row++){
  for(let col=firstCol;col<=lastCol;col++){
   needed.push({key:col+','+row,row,col,x:left+col*span,y:top+row*span});
  }
 }
 // Download center-visible tiles first, then fill the viewport around them.
 needed.sort((a,b)=>{
  const da=Math.hypot(a.x+span/2-width/2,a.y+span/2-height/2);
  const db=Math.hypot(b.x+span/2-width/2,b.y+span/2-height/2);
  return da-db;
 });
 return {needed,span};
}
function requestTile(entry){
 if(tileImages.has(entry.key)||tilePending.has(entry.key)||tileFailed.has(entry.key)||
    tileInFlight>=TILE_CONCURRENT_LOADS)return;
 tilePending.add(entry.key);tileInFlight++;tileRequests++;
 const img=new Image();img.decoding='async';
 const settled=()=>{
  tilePending.delete(entry.key);tileInFlight--;
  if(!document.hidden)update();
 };
 img.onload=()=>{
  if(img.naturalWidth!==TILE_SIZE||img.naturalHeight!==TILE_SIZE){
   tileFailed.add(entry.key);settled();return;
  }
  tileImages.set(entry.key,img);
  // Keep a bounded set of decoded bitmap tiles. Unloaded images can be
  // requested again and remain in the browser HTTP cache.
  const maxCache=Math.max(TILE_CACHE_LIMIT,activeTiles+6);
  while(tileImages.size>maxCache){
   const oldest=tileImages.keys().next().value;
   tileImages.delete(oldest);
  }
  settled();
 };
 img.onerror=()=>{tileFailed.add(entry.key);settled();};
 img.src='./tiles/'+entry.row+'-'+entry.col+'.webp?v='+TILE_VERSION;
}
function paintTiles(){
 if(!tilesAvailable||view.zoom>TILE_ZOOM_LIMIT||window.__smallBakoBaking)return false;
 const viewport=tileViewport();
 if(!viewport){tileMode='out-of-atlas';activeTiles=0;return false;}
 const {needed,span}=viewport;
 activeTiles=needed.length;
 for(const tile of needed)if(!tileImages.has(tile.key))requestTile(tile);
 if(!needed.every(tile=>tileImages.has(tile.key))){
  tileMode='loading';tileFallbackFrames++;return false;
 }
 ctx.fillStyle='#c9dcbc';ctx.fillRect(0,0,width,height);
 ctx.imageSmoothingEnabled=true;
 ctx.imageSmoothingQuality='high';
 for(const tile of needed){
  const img=tileImages.get(tile.key);
  // Refresh LRU while the user navigates between downtown and Brundage.
  tileImages.delete(tile.key);tileImages.set(tile.key,img);
  ctx.drawImage(img,tile.x,tile.y,span+.15,span+.15);
 }
 // Street Check highlights remain live on top of the pre-rendered streets.
 if(selectedRoad)route(selectedRoad.p,selectedRoad.w+5,'#f0be55');
 tileMode='tiles';tileFrames++;
 visibleBuildings=0;visibleRoads=0;
 return true;
}
function draw(){
 if(!needsDraw)return;
 const startedAt=performance.now();needsDraw=false;
 fastFrame=startedAt<interactionUntil&&!window.__smallBakoBaking;
 renderCount++;if(fastFrame)fastRenderCount++;
 if(paintTiles()){paintMs=performance.now()-startedAt;return;}
 if(!tilesAvailable||view.zoom>TILE_ZOOM_LIMIT||window.__smallBakoBaking){
  tileMode='vector';activeTiles=0;
 }
 ctx.clearRect(0,0,width,height);ctx.fillStyle='#c9dcbc';ctx.fillRect(0,0,width,height);
 ctx.save();ctx.fillStyle='#e0e8d0';ctx.globalAlpha=.4;
 // Decorative subtle block texture stays static with the camera.
 for(let k=-12;k<=12;k++)for(let j=-12;j<=12;j++){const x=screen(k*100,j*100);if(x.x>-50&&x.x<width+50&&x.y>-50&&x.y<height+50)ctx.fillRect(x.x,x.y,1.5,1.5);}
 ctx.restore();
 // OSM way vertices are real centerline geometry, but street edges are
 // indicative visual widths: avoid fabricating paint, lane stripes or crossings.
 // Skip offscreen geometry with cached isometric bounds.
 const shift=iso(-view.x,-view.z);
 const sx=width/2+camera.offsetX+shift.x*view.zoom;
 const sy=height/2+camera.offsetY+shift.y*view.zoom;
 const nearbyRoads=roads.filter(r=>isVisible(r._bounds,sx,sy,100));
 visibleRoads=nearbyRoads.length;
 for(const r of nearbyRoads)route(r.p,r.w+3,'#ded9c8');
 if(selectedRoad)route(selectedRoad.p,selectedRoad.w+5,'#f0be55');
 for(const r of nearbyRoads)route(r.p,r.w,r.color);
 if(!fastFrame){streetLife(nearbyRoads);streetFurniture(nearbyRoads);}
 const pad=Math.max(135,view.zoom*60);
 visibleBuildings=0;
 for(const b of orderedBuildings){
  if(!isVisible(b._bounds,sx,sy,pad))continue;
  building(b);visibleBuildings++;
 }
 paintMs=performance.now()-startedAt;
}
function scheduleDraw(){
 if(renderQueued)return;
 renderQueued=true;
 requestAnimationFrame(now=>{
  renderQueued=false;
  if(!needsDraw)return;
  if(now<interactionUntil&&now-lastFrameAt<28){scheduleDraw();return;}
  draw();lastFrameAt=now;
  // Notify the overlays only when the base map has actually rendered.
  // This caps expensive labels, place signs and lighting at the map's own
  // interaction frame rate instead of redrawing them on every raw pointer event.
  window.dispatchEvent(new Event('small-bako-view-changed'));
 });
}
function update(){needsDraw=true;scheduleDraw();}
function reset(){smoothSearchToken++;view.x=0;view.z=0;view.zoom=width<650?.52:.78;camera.offsetX=0;camera.offsetY=0;info.hidden=true;update();}
function focusMapPosition(lat,lon,zoom,caption){
 const p=toWorld({lat,lon});
 view.x=p.x;view.z=p.z;view.zoom=zoom;
 camera.offsetX=0;camera.offsetY=width<650?15:35;
 info.textContent=caption;info.hidden=false;update();
}
function southernMapReady(){
 // Do not jump users into empty space before GitHub publishes the larger snapshot.
 return buildings.filter(b=>b.cz>1400).length>=20;
}
window.smallBakoFocusPoint=(lat,lon,zoom=1.8)=>{
 if(!Number.isFinite(lat)||!Number.isFinite(lon))return;
 focusMapPosition(lat,lon,zoom,'📍 Mapped OpenStreetMap location');
};
function gotoBrundage(){
 if(!southernMapReady()){
   info.textContent='Brundage area map data is still being updated. Downtown remains available.';
   info.hidden=false;return;
 }
 // Brundage Lane and S Chester Ave, south end of the expanded downtown corridor.
 focusMapPosition(35.3540,-119.0190,width<650?.77:1.15,
   '📍 Brundage Lane at S Chester Avenue · South Bakersfield');
}
function showFullArea(){
 if(!southernMapReady()){
   info.textContent='Southern blocks are still being added to the map data.';
   info.hidden=false;return;
 }
 // Overview spans the original downtown focus and Brundage Lane.
 focusMapPosition(35.3637,-119.0192,width<650?.31:.52,
   '🗺️ Expanded Bakersfield · Downtown to Brundage Lane');
}
function zoomAt(factor,x=width/2,y=height/2){
 const old=view.zoom;view.zoom=Math.min(4,Math.max(.22,view.zoom*factor));const scale=view.zoom/old;
 camera.offsetX=x-width/2-(x-width/2-camera.offsetX)*scale;
 camera.offsetY=y-height/2-(y-height/2-camera.offsetY)*scale;
 update();
}
function showBuildingInfo(b){
 info.replaceChildren();
 const heading=document.createElement('strong');
 heading.textContent=b.name;
 const metadata=document.createElement('div');
 metadata.style.marginTop='6px';
 const heightDesc=b.heightSource==='mapped height'?'OSM-tagged height':
  b.heightSource==='mapped floors'?(b.source==='bakersfield_city_gis'?'Approximate height from City GIS mapped stories':'Approximate height from OSM floor count'):
  'Illustrative height (not measured)';
 metadata.textContent=Math.round(b.h*3.28084)+' ft tall on map · '+heightDesc+
  (b.floorCount!==null?' · '+b.floorCount+' mapped levels':'')+
  (b.roofTagged?' · roof: '+b.roofShape:'');
 const link=document.createElement('a');
 link.href=b.source==='bakersfield_city_gis'?
  'https://gis.bakersfieldcity.us/webmaps/rest/services/General/Buildings/MapServer/0':
  'https://www.openstreetmap.org/way/'+String(b.id);
 link.target='_blank';link.rel='noopener noreferrer';
 link.textContent=b.source==='bakersfield_city_gis'?'City of Bakersfield GIS footprint ↗':'Inspect OSM building ↗';
 if(b.source==='bakersfield_city_gis'){
  const note=document.createElement('small');note.style.display='block';note.style.marginTop='5px';
  note.textContent='City GIS-mapped footprint; stories and named facilities may be outdated. Not proof of current occupancy.';
  metadata.append(document.createElement('div'),note);
 }
 link.style.display='block';link.style.marginTop='7px';
 info.append(heading,metadata,link);info.hidden=false;
 // Match the physical building to assessed LAND parcels through real polygon
 // intersections, never from a business's storefront or occupant name.
 window.SmallBakoParcelInfo?.show(b.id,info);
 // Zoning is a separate optional, source-backed GIS point sample.
 window.SmallBakoZoning?.appendForWorld(b.cx,b.cz,info);
}
function focusBuilding(id){
 const b=buildings.find(item=>item.id===id);
 if(!b){info.hidden=false;info.textContent='This landmark is not available in our map snapshot.';return;}
 view.x=b.cx;view.z=b.cz;view.zoom=2.3;camera.offsetX=0;camera.offsetY=100;
 showBuildingInfo(b);update();
}
// Useful for source-grounded building selection in other map panels and tests.
window.smallBakoInspectBuilding=id=>focusBuilding(Number(id));
// Animate to verified local search results. User pan/zoom cancels the journey;
// reduced-motion preferences render immediately. No remote geocoder required.
window.smallBakoSearchNavigate=({lat,lon,zoom=2.05,buildingId=null,caption='',suppressInfo=false}={})=>{
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||
    lat<35.3525||lat>35.3792||lon< -119.0265||lon> -119.0115)return false;
 const target=toWorld({lat,lon}),token=++smoothSearchToken;
 const start={x:view.x,z:view.z,zoom:view.zoom,ox:camera.offsetX,oy:camera.offsetY};
 const end={x:target.x,z:target.z,zoom:Math.max(.5,Math.min(3.3,zoom)),ox:0,oy:width<650?18:35};
 const b=buildingId===null?null:buildings.find(b=>b.id===Number(buildingId));
 const finish=()=>{
  if(token!==smoothSearchToken)return;
  if(b)showBuildingInfo(b);
  else if(suppressInfo)info.hidden=true;
  else if(caption){info.textContent=String(caption).slice(0,160);info.hidden=false;}
 };
 const apply=t=>{
  view.x=start.x+(end.x-start.x)*t;
  view.z=start.z+(end.z-start.z)*t;
  view.zoom=start.zoom+(end.zoom-start.zoom)*t;
  camera.offsetX=start.ox+(end.ox-start.ox)*t;
  camera.offsetY=start.oy+(end.oy-start.oy)*t;update();
 };
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){apply(1);finish();return true;}
 const began=performance.now(),duration=535;
 function frame(now){
  if(token!==smoothSearchToken)return;
  const t=Math.min(1,(now-began)/duration);apply(1-Math.pow(1-t,3));
  if(t<1)requestAnimationFrame(frame);else finish();
 }
 requestAnimationFrame(frame);return true;
};
function gotoFox(){if(!fox){info.hidden=false;info.textContent='Fox Theater not found in map data';return;}focusBuilding(fox.id);}
function showRoadInfo(r){
 selectedRoad=r;info.replaceChildren();
 const title=document.createElement('strong');
 title.textContent=r.name||'Unnamed mapped roadway';
 const details=document.createElement('div');details.style.marginTop='6px';
 const titleCase=r.kind.replaceAll('_',' ');
 details.textContent='OSM class: '+titleCase+
  (r.service?' · '+r.service.replaceAll('_',' '):'')+
  (r.access?' · access: '+r.access:'')+
  (r.oneWay?' · one-way (mapped)':'')+
  (r.lanes!==null?' · '+r.lanes+' tagged lane(s)':'');
 const note=document.createElement('div');note.style.marginTop='6px';
 note.textContent='Street geometry: OSM centerline. Drawn width '+r.w.toFixed(1)+' m · '+r.widthSource+'. Not surveyed curbs or lane markings.';
 const link=document.createElement('a');
 link.href='https://www.openstreetmap.org/way/'+String(r.id);
 link.target='_blank';link.rel='noopener noreferrer';
 link.style.display='block';link.style.marginTop='7px';
 link.textContent='Check road in OpenStreetMap ↗';
 info.append(title,details,note,link);info.hidden=false;
 update();
}
function findRoadAt(x,y){
 let best=null,dist=Infinity;
 for(const r of roads){
  if(r.p.length<2)continue;
  for(let j=1;j<r.p.length;j++){
   const a=screen(r.p[j-1].x,r.p[j-1].z),b=screen(r.p[j].x,r.p[j].z);
   const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
   if(len2<.1)continue;
   if(Math.max(a.x,b.x)+16<x||Math.min(a.x,b.x)-16>x||
      Math.max(a.y,b.y)+16<y||Math.min(a.y,b.y)-16>y)continue;
   const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/len2));
   const d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
   if(d<dist){best=r;dist=d;}
  }
 }
 return best&&dist<=Math.max(9,Math.min(17,best.w*view.zoom*.5+6))?best:null;
}
function setStreetInspector(active){
 inspectingStreets=active;
 const btn=document.getElementById('streetCheck');
 if(btn){
  btn.setAttribute('aria-pressed',String(active));
  btn.textContent=active?'🛣️ Street Check: ON':'🛣️ Street Check';
 }
 if(!active){selectedRoad=null;info.hidden=true;}
 else {info.textContent='Street Check ON · Click any road to see its OSM name, type and mapped centerline source.';info.hidden=false;}
 update();
}
function hitTest(x,y){
 // Use the painter order already computed at load, no 3,769-way click sorting.
 const shift=iso(-view.x,-view.z);
 const sx=width/2+camera.offsetX+shift.x*view.zoom,sy=height/2+camera.offsetY+shift.y*view.zoom;
 for(let i=orderedBuildings.length-1;i>=0;i--){
  const b=orderedBuildings[i];
  if(!isVisible(b._bounds,sx,sy,45))continue;
  if(b.points.length<3)continue;ctx.beginPath();shape(b.points,b.h);
  if(ctx.isPointInPath(x,y))return b;
 }
 return null;
}
// Globe-free map gestures: drag to pan, pinch to zoom, and double-click to zoom.
const pointers=new Map();
let gestureDistance=0, gestureCenter=null;
function pair(){
 const p=[...pointers.values()].slice(0,2);
 if(p.length<2)return null;
 return {x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2,d:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)};
}
canvas.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'&&e.button!==0)return;
 canvas.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false});
 if(pointers.size===1)canvas.classList.add('dragging');
 if(pointers.size>=2){gestureCenter=pair();gestureDistance=gestureCenter?.d||0;for(const p of pointers.values())p.moved=true;}
});
canvas.addEventListener('pointermove',e=>{
 const p=pointers.get(e.pointerId);if(!p)return;
 const dx=e.clientX-p.x,dy=e.clientY-p.y;
 if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>5)p.moved=true;
 p.x=e.clientX;p.y=e.clientY;
 if(pointers.size>=2){
  navigate();
  const next=pair();if(!next)return;
  if(gestureCenter){camera.offsetX+=next.x-gestureCenter.x;camera.offsetY+=next.y-gestureCenter.y;}
  if(gestureDistance>8&&next.d>8)zoomAt(Math.max(.75,Math.min(1.33,next.d/gestureDistance)),next.x,next.y);
  gestureCenter=next;gestureDistance=next.d;update();
 }else{if(dx||dy){navigate();camera.offsetX+=dx;camera.offsetY+=dy;update();}}
});
function endPointer(e){
 const p=pointers.get(e.pointerId);if(!p)return;
 const clicked=!p.moved&&pointers.size===1;
 pointers.delete(e.pointerId);
 if(pointers.size<2){gestureCenter=null;gestureDistance=0;}
 if(!pointers.size)canvas.classList.remove('dragging');
 if(clicked){
  if(inspectingStreets){
   const r=findRoadAt(e.clientX,e.clientY);
   if(r)showRoadInfo(r);
   else {selectedRoad=null;info.textContent='No mapped roadway at that spot. Try clicking nearer a street.';info.hidden=false;update();}
  }else if(window.smallBakoPropertyState?.().enabled&&
   window.SmallBakoPropertyExplorer?.hitTest(e.clientX,e.clientY)){
   // In parcel mode, a parcel takes priority over storefront pins.
  }else{
   const business=window.smallBakoBusinessHitTest?.(e.clientX,e.clientY);
   if(business){window.smallBakoBusinessShow?.(business);info.hidden=true;}
   else {
    const vehicle=window.smallBakoTransitVehicleHitTest?.(e.clientX,e.clientY);
    if(vehicle){window.smallBakoTransitShowVehicle?.(vehicle,false);}
    else {
     const transitStop=window.smallBakoTransitStopHitTest?.(e.clientX,e.clientY);
     if(transitStop){window.smallBakoTransitShowStop?.(transitStop);}
     else {
      const b=hitTest(e.clientX,e.clientY);
      if(b)showBuildingInfo(b);
      else if(!window.SmallBakoZoning?.hitTest(e.clientX,e.clientY))info.hidden=true;
     }
    }
   }
  }
 }
}
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('lostpointercapture',endPointer);
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 // Normalize trackpad pixel deltas instead of fixed 19% jumps per scroll event.
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);
 const factor=Math.exp(-Math.max(-250,Math.min(250,delta))*.0023);
 if(Math.abs(factor-1)<.00005)return;
 navigate();zoomAt(factor,e.clientX,e.clientY);
},{passive:false});
canvas.addEventListener('dblclick',e=>{e.preventDefault();zoomAt(1.5,e.clientX,e.clientY);});
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.target?.matches?.('input,textarea,select,[contenteditable]'))return;
 const step=85,move={
  ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]
 };
 if(move[e.key]){e.preventDefault();camera.offsetX+=move[e.key][0];camera.offsetY+=move[e.key][1];update();}
 else if(e.key==='+'||e.key==='='){e.preventDefault();zoomAt(1.25);}
 else if(e.key==='-'){e.preventDefault();zoomAt(.8);}
 else if(e.key==='0'){e.preventDefault();reset();}
});
document.getElementById('home').onclick=reset;document.getElementById('fox').onclick=gotoFox;
document.getElementById('brundage')?.addEventListener('click',gotoBrundage);
document.getElementById('streetCheck')?.addEventListener('click',()=>setStreetInspector(!inspectingStreets));
document.getElementById('wholeArea')?.addEventListener('click',showFullArea);
const padreButton=document.getElementById('padre');if(padreButton)padreButton.onclick=()=>focusBuilding(59480517);
document.getElementById('zoomIn').onclick=()=>zoomAt(1.3);document.getElementById('zoomOut').onclick=()=>zoomAt(1/1.3);
document.getElementById('export').onclick=()=>{draw();const a=document.createElement('a');a.download='small-bako-illustration.png';a.href=window.SmallBakoColorStudio?.exportIllustration(canvas)||canvas.toDataURL('image/png');a.click();};
window.addEventListener('resize',()=>{resize();update();});
async function load(){
 try{
   const res=await fetch('./data/downtown.json',{cache:'default'});if(!res.ok)throw Error('Dataset HTTP '+res.status);
   const json=await res.json();
   cityBuildingCount=Math.max(0,Number(json.small_bako_building_sources?.city_gis_buildings)||0);
   if(tilesAvailable&&Number(tileManifest?.cityBuildings||0)!==cityBuildingCount){
    tilesAvailable=false;tileImages.clear();tileMode='stale';
    console.info('New city building polygons detected; drawing live vectors until tile bake completes.');
   }
   for(const element of json.elements||[]){
     if(!element.geometry)continue;const points=element.geometry.map(toWorld);const tags=element.tags||{};
     if(tags.highway){
       if(!streetModel)throw Error('Street model script failed to load');
       const road=streetModel.resolve(tags,points,element.id);
       if(road){road._index=roads.length;road._bounds=isoBounds(road.p);roads.push(road);}
     }
     else if(tags.building&&points.length>=4){
       // Use actual OSM outlines, tagged height/levels, roof shape and colours.
       // Unknown heights are explicit, conservative approximations, NOT random.
       if(!buildingModel)throw Error('Building model script failed to load');
       const b=buildingModel.resolve(Math.abs(element.id||1),tags,points);
       if(!b)continue;
       b.color=b.wall;
       b.source=tags['small_bako:source']||'osm';
       b.estimated=b.heightSource!=='mapped height';
        b._bounds=isoBounds(b.points,b.h+3);
        b._shade=shade(b.color,-.15);
       buildings.push(b);
       if(b.id===59516616)fox=b;
     }
   }
   if(!buildings.length||!roads.length)throw Error('Geometry incomplete');
    orderedBuildings=buildings.slice().sort((a,b)=>(a.cx+a.cz)-(b.cx+b.cz));
   const surveyed=buildings.filter(b=>b.heightSource==='mapped height').length;
   const floorMapped=buildings.filter(b=>b.heightSource==='mapped floors').length;
   status.textContent='Mapped buildings '+buildings.length+
    (cityBuildingCount?' · OSM '+(buildings.length-cityBuildingCount)+' + City GIS '+cityBuildingCount:' · OpenStreetMap')+
    ' · heights: '+surveyed+' tagged, '+floorMapped+' floor-based, others estimated';
   update();
   window.smallBakoBakeTile=(col,row)=>{
     if(!Number.isInteger(col)||!Number.isInteger(row)||col<0||col>=TILE_COLS||row<0||row>=TILE_ROWS)throw Error('Invalid tile');
     const previous={zoom:view.zoom,offsetX:camera.offsetX,offsetY:camera.offsetY};
     window.__smallBakoBaking=true;
     view.zoom=BAKE_ZOOM;
     camera.offsetX=(TILE_COLS/2-col-.5)*TILE_SIZE;
     camera.offsetY=(TILE_ROWS/2-row-.5)*TILE_SIZE;
     needsDraw=true;draw();
     const image=canvas.toDataURL('image/webp',.86);
     if(!image.startsWith('data:image/webp;base64,'))throw Error('Chromium WebP tile export not supported');
     view.zoom=previous.zoom;camera.offsetX=previous.offsetX;camera.offsetY=previous.offsetY;
     window.__smallBakoBaking=false;needsDraw=true;draw();
     return image;
   };
   const sharedView={roads,buildings,zoom:view.zoom,project:screen,ready:true};
    window.smallBakoTrafficState=()=>{sharedView.zoom=view.zoom;return sharedView;};
    window.smallBakoRenderStats=()=>({
     roadsTotal:roads.length,buildingsTotal:buildings.length,
     visibleRoads,visibleBuildings,renderCount,fastRenderCount,
     fastFrame,lastDrawMs:Math.round(paintMs*10)/10,dpr:pixelRatio,zoom:view.zoom,
     tileMode,tilesReady:tilesAvailable,tileBuild,tileFrames,tileFallbackFrames,
     activeTiles,cachedTiles:tileImages.size,tileRequests,failedTiles:tileFailed.size,cityBuildings:cityBuildingCount
    });
   window.dispatchEvent(new Event('small-bako-roads-ready'));
   // The atlas manifest starts fetching in parallel with the large OSM JSON.
 }catch(error){status.textContent='Map unavailable: '+error.message+' · Try reloading';console.error(error);}
}
async function loadTiles(){
 try{
  // Manifest validation prevents stale PNGs/incorrect footprint atlases from
  // overriding accurate live vectors after map-model revisions.
  const response=await fetch('./tiles/manifest.json?v='+TILE_VERSION,{cache:'no-cache'});
  if(!response.ok)throw Error('No tile atlas manifest (HTTP '+response.status+')');
  const manifest=await response.json();
  if(manifest.type!=='small-bako-illustrated'||manifest.version!==TILE_VERSION||
     manifest.tileSize!==TILE_SIZE||manifest.columns!==TILE_COLS||
     manifest.rows!==TILE_ROWS||manifest.zoom!==BAKE_ZOOM||
     manifest.format!=='webp'){
   console.info('Small Bako: vector fallback while matching tile atlas is generated.');
   return;
  }
  tileManifest=manifest;tileBuild=String(manifest.sourceHash||'').slice(0,12);
  if(Number(manifest.cityBuildings||0)!==cityBuildingCount&&window.smallBakoTrafficState?.()?.ready){
   console.info('City building data is newer than tile atlas; using current vectors.');
   return;
  }
  tilesAvailable=true;
  // Actual image downloads occur only for the current visible tile rows and
  // columns. A visitor never has to fetch the entire atlas up front.
  update();
 }catch(error){console.warn('Baked tiles unavailable; vectors remain active:',error.message);}
}
window.smallBakoTileState=()=>({
 enabled:USE_BAKED_TILES,manifestReady:tilesAvailable,mode:tileMode,
 build:tileBuild,frameCount:tileFrames,fallbackFrames:tileFallbackFrames,
 visibleTiles:activeTiles,loadedTiles:tileImages.size,loadingTiles:tilePending.size,
 requests:tileRequests,failedTiles:tileFailed.size,zoom:view.zoom
});
resize();reset();
if(USE_BAKED_TILES&&!new URLSearchParams(location.search).has('bake'))loadTiles();
load();
})();
