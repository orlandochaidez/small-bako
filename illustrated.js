/* Small Bako illustrated map v1.3. Source: OSM geometry, no Google imagery or AI redraw. */
(()=>{
'use strict';
const canvas=document.getElementById('map'),ctx=canvas.getContext('2d',{alpha:false});
const status=document.getElementById('status'),info=document.getElementById('info');
const origin={lat:35.3741,lon:-119.0192};
const lonScale=111320*Math.cos(origin.lat*Math.PI/180),latScale=111132;
const palette=['#e8bda1','#e0d6b1','#a9c8be','#edc8b9','#cbd8ac','#e7d8be','#d2b6a5','#a6c6c5'];
const roofs=['#e7dfc8','#d8c5b2','#bfcfca','#e2c9ab','#c5c9bc','#dbd7c2'];
const view={x:0,z:0,zoom:0.78},camera={offsetX:0,offsetY:0};
let width=0,height=0,pixelRatio=1,roads=[],buildings=[],fox=null,needsDraw=true;
// Prefer the current vector artwork until its pre-rendered tile atlas is regenerated.
const USE_BAKED_TILES=false;
const TILE_SIZE=768, TILE_COLS=4, TILE_ROWS=4, BAKE_ZOOM=2;
const tileImages=new Map();let tilesAvailable=false;
const toWorld=p=>({x:(p.lon-origin.lon)*lonScale,z:-(p.lat-origin.lat)*latScale});
const iso=(x,z,h=0)=>({x:(x-z)*0.70710678,y:(x+z)*0.40824829-h*0.82});
function screen(x,z,h=0){const p=iso(x-view.x,z-view.z,h);return {x:width/2+camera.offsetX+p.x*view.zoom,y:height/2+camera.offsetY+p.y*view.zoom};}
function resize(){pixelRatio=Math.min(window.devicePixelRatio||1,2);width=innerWidth;height=innerHeight;canvas.width=Math.round(width*pixelRatio);canvas.height=Math.round(height*pixelRatio);canvas.style.width=width+'px';canvas.style.height=height+'px';ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);needsDraw=true;}
function shape(points,h=0){if(!points.length)return;const p=screen(points[0].x,points[0].z,h);ctx.moveTo(p.x,p.y);for(let i=1;i<points.length;i++){const q=screen(points[i].x,points[i].z,h);ctx.lineTo(q.x,q.y);}ctx.closePath();}
function polygon(points,fill,stroke,weight=1){ctx.beginPath();shape(points);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}}
function route(points,w,fill){if(points.length<2)return;ctx.beginPath();const p=screen(points[0].x,points[0].z);ctx.moveTo(p.x,p.y);for(let i=1;i<points.length;i++){const q=screen(points[i].x,points[i].z);ctx.lineTo(q.x,q.y);}ctx.lineWidth=Math.max(1,w*view.zoom);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=fill;ctx.stroke();}
function intersectionMarkings(){
 // Decorative crossings only at road way endpoints near another way endpoint.
 // Not a verified inventory of real intersections / marked crosswalks.
 if(view.zoom<.4)return;
 const endpoints=[];
 for(let k=0;k<roads.length;k++){
   const road=roads[k];if(road.p.length<2||road.w<9)continue;
   for(const atEnd of [false,true]){
     const p=atEnd?road.p[road.p.length-1]:road.p[0];
     const next=atEnd?road.p[road.p.length-2]:road.p[1];
     const dx=next.x-p.x,dz=next.z-p.z,len=Math.hypot(dx,dz);
     if(len<8)continue;
     endpoints.push({p,dx:dx/len,dz:dz/len,w:road.w,key:k});
   }
 }
 const used=new Set();let drawn=0;
 for(let i=0;i<endpoints.length&&drawn<120;i++){
   const e=endpoints[i];let shared=false;
   for(let j=0;j<endpoints.length;j++){
     if(e.key===endpoints[j].key)continue;
     const q=endpoints[j].p;
     if(Math.hypot(e.p.x-q.x,e.p.z-q.z)<14){shared=true;break;}
   }
   if(!shared)continue;
   const grid=Math.round(e.p.x/14)+','+Math.round(e.p.z/14)+','+Math.round(Math.atan2(e.dz,e.dx)*3);
   if(used.has(grid))continue;used.add(grid);
   const nx=-e.dz,nz=e.dx;const roadHalf=e.w*.45;
   const bands=5;const centerX=e.p.x+e.dx*7,centerZ=e.p.z+e.dz*7;
   for(let b=0;b<bands;b++){
     const f=(b+0.5)/bands*2-1,side=f*roadHalf;
     const a=screen(centerX+nx*side-e.dx*2.1,centerZ+nz*side-e.dz*2.1);
     const c=screen(centerX+nx*side+e.dx*2.1,centerZ+nz*side+e.dz*2.1);
     const thickness=Math.max(1.1,view.zoom*1.1);
     ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(c.x,c.y);
     ctx.lineWidth=thickness;ctx.strokeStyle='#f7ebd3e0';ctx.lineCap='butt';ctx.stroke();
   }
   drawn++;
 }
}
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
function streetLife(){
 // Decorative placements, not a surveyed tree or parking inventory.
 // Stable formulas ensure baked tiles and live render look identical.
 if(view.zoom<.28)return;
 let trees=0,carsDrawn=0;
 for(let k=0;k<roads.length;k++){
   const r=roads[k];if(r.w<9)continue;
   for(let i=1;i<r.p.length;i++){
     const a=r.p[i-1],b=r.p[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
     if(len<38)continue;
     const nx=-dz/len,nz=dx/len;
     const steps=Math.min(8,Math.floor(len/35));
     for(let j=1;j<=steps;j++){
       const f=j/(steps+1),x=a.x+dx*f,z=a.z+dz*f;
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
function streetFurniture(){
 // Procedural street furniture follows the mapped roads but is artistic, not surveyed.
 if(view.zoom<.46)return;
 let lamps=0,planters=0;
 for(let k=0;k<roads.length;k++){
  const r=roads[k];if(r.w<9)continue;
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
 const floors=Math.max(1,Math.min(10,Math.round(b.h/3.6)));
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
function building(b){
 const p=b.points;if(p.length<3)return;const h=b.h,zShift=b.h*view.zoom*.82;
 // A soft illustrated footprint shadow, independent of any Google 3D imagery.
 const a=screen(p[0].x+3,p[0].z+3);ctx.beginPath();ctx.moveTo(a.x+7,a.y+8);
 for(let i=1;i<p.length;i++){const q=screen(p[i].x+3,p[i].z+3);ctx.lineTo(q.x+7,q.y+8);}
 ctx.closePath();ctx.fillStyle='#56725b22';ctx.fill();
 const sideA=b.color,sideB=shade(sideA,-0.15);
 for(let i=0;i<p.length-1;i++){
   const a=screen(p[i].x,p[i].z),bb=screen(p[i+1].x,p[i+1].z);
   const depth=(p[i+1].x-p[i].x)+(p[i+1].z-p[i].z);
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(bb.x,bb.y);ctx.lineTo(bb.x,bb.y-zShift);ctx.lineTo(a.x,a.y-zShift);ctx.closePath();
   ctx.fillStyle=depth>0?sideA:sideB;ctx.fill();ctx.strokeStyle='#6c736751';ctx.lineWidth=.7;ctx.stroke();
   facadeDetail(a,bb,b,i,zShift);
   paintedWallArt(a,bb,b,i,zShift);
   storefrontSign(a,bb,b,i,zShift);
 }
 ctx.beginPath();shape(p,b.h);ctx.fillStyle=b.roof;ctx.fill();ctx.lineWidth=Math.max(.6,view.zoom*.9);ctx.strokeStyle='#5b625773';ctx.stroke();
 roofDetail(b);
 rooftopIllustrations(b);
 roofTypeDetail(b);
 landmarkSign(b);
}
function shade(hex,amount){const n=parseInt(hex.slice(1),16),part=i=>Math.round(Math.max(0,Math.min(255,((n>>i)&255)*(1+amount))));return '#'+[part(16),part(8),part(0)].map(c=>c.toString(16).padStart(2,'0')).join('');}
function draw(){
 if(!needsDraw)return;needsDraw=false;
 if(tilesAvailable && view.zoom<=BAKE_ZOOM*1.08 && !window.__smallBakoBaking){
   ctx.fillStyle='#c9dcbc';ctx.fillRect(0,0,width,height);
   const scale=view.zoom/BAKE_ZOOM;
   const originShift=iso(-view.x,-view.z);
   // Baked tile (0,0) starts half an atlas to the upper left of the map origin.
   for(let row=0;row<TILE_ROWS;row++)for(let col=0;col<TILE_COLS;col++){
     const img=tileImages.get(col+','+row);if(!img)continue;
     const x=width/2+camera.offsetX+originShift.x*view.zoom+(col*TILE_SIZE-TILE_COLS*TILE_SIZE/2)*scale;
     const y=height/2+camera.offsetY+originShift.y*view.zoom+(row*TILE_SIZE-TILE_ROWS*TILE_SIZE/2)*scale;
     const size=TILE_SIZE*scale;
     if(x+size>=0&&y+size>=0&&x<=width&&y<=height)ctx.drawImage(img,x,y,size+.12,size+.12);
   }
   return;
 }
 ctx.clearRect(0,0,width,height);ctx.fillStyle='#c9dcbc';ctx.fillRect(0,0,width,height);
 ctx.save();ctx.fillStyle='#e0e8d0';ctx.globalAlpha=.4;
 // Decorative subtle block texture stays static with the camera.
 for(let k=-12;k<=12;k++)for(let j=-12;j<=12;j++){const x=screen(k*100,j*100);if(x.x>-50&&x.x<width+50&&x.y>-50&&x.y<height+50)ctx.fillRect(x.x,x.y,1.5,1.5);}
 ctx.restore();
 for(const r of roads)route(r.p,r.w+3,'#e7ddc7');
 for(const r of roads)route(r.p,r.w,'#77827e');
 // Tiny road center strokes.
 if(view.zoom>.9)for(const r of roads){if(r.w<9||r.p.length<2)continue;const p=r.p;for(let k=1;k<p.length;k++){const a=p[k-1],b=p[k],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<28)continue;for(let d=12;d<len-8;d+=23){const mid=d+3,dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;route([{x:a.x+dx*d,z:a.z+dz*d},{x:a.x+dx*mid,z:a.z+dz*mid}],.55,'#f3e6c5');}}}
 intersectionMarkings();
 streetLife();
 streetFurniture();
 const sorted=buildings.filter(b=>{
  // Skip distant blocks when the mapped area grows south to Brundage.
  // This leaves rooftop drawing and hit testing unchanged.
  const p=screen(b.cx,b.cz,b.h*.5);
  const pad=Math.max(240,view.zoom*145);
  return p.x>-pad&&p.x<width+pad&&p.y>-pad&&p.y<height+pad;
 }).sort((a,b)=>(a.cx+a.cz)-(b.cx+b.cz));
 for(const b of sorted)building(b);
}
function update(){needsDraw=true;requestAnimationFrame(draw);window.dispatchEvent(new Event('small-bako-view-changed'));}
function reset(){view.x=0;view.z=0;view.zoom=width<650?.52:.78;camera.offsetX=0;camera.offsetY=0;info.hidden=true;update();}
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
function focusBuilding(id){const b=buildings.find(item=>item.id===id);if(!b){info.hidden=false;info.textContent='This landmark is not available in our map snapshot.';return;}view.x=b.cx;view.z=b.cz;view.zoom=2.3;camera.offsetX=0;camera.offsetY=100;info.textContent=b.name+(b.estimated?' · Illustrated height':'');info.hidden=false;update();}
function gotoFox(){if(!fox){info.hidden=false;info.textContent='Fox Theater not found in map data';return;}view.x=fox.cx;view.z=fox.cz;view.zoom=2.3;camera.offsetX=0;camera.offsetY=105;info.textContent='🎭 Majestic Fox Theater · 2001 H Street';info.hidden=false;update();}
function hitTest(x,y){
 // Approximate top-face polygon hit test, in reverse painter order.
 for(const b of buildings.slice().sort((a,b)=>(b.cx+b.cz)-(a.cx+a.cz))){
   if(b.points.length<3)continue;ctx.beginPath();shape(b.points,b.h);
   if(ctx.isPointInPath(x,y))return b;
 }return null;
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
  const next=pair();if(!next)return;
  if(gestureCenter){camera.offsetX+=next.x-gestureCenter.x;camera.offsetY+=next.y-gestureCenter.y;}
  if(gestureDistance>8&&next.d>8)zoomAt(Math.max(.75,Math.min(1.33,next.d/gestureDistance)),next.x,next.y);
  gestureCenter=next;gestureDistance=next.d;update();
 }else{camera.offsetX+=dx;camera.offsetY+=dy;update();}
});
function endPointer(e){
 const p=pointers.get(e.pointerId);if(!p)return;
 const clicked=!p.moved&&pointers.size===1;
 pointers.delete(e.pointerId);
 if(pointers.size<2){gestureCenter=null;gestureDistance=0;}
 if(!pointers.size)canvas.classList.remove('dragging');
 if(clicked){
  const b=hitTest(e.clientX,e.clientY);
  if(b){info.hidden=false;info.textContent=b.name+(b.estimated?' · Height estimated':'');}
  else info.hidden=true;
 }
}
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('lostpointercapture',endPointer);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.deltaY>0?.84:1.19,e.clientX,e.clientY);},{passive:false});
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
document.getElementById('wholeArea')?.addEventListener('click',showFullArea);
const padreButton=document.getElementById('padre');if(padreButton)padreButton.onclick=()=>focusBuilding(59480517);
document.getElementById('zoomIn').onclick=()=>zoomAt(1.3);document.getElementById('zoomOut').onclick=()=>zoomAt(1/1.3);
document.getElementById('export').onclick=()=>{draw();const a=document.createElement('a');a.download='small-bako-illustration.png';a.href=canvas.toDataURL('image/png');a.click();};
window.addEventListener('resize',()=>{resize();update();});
async function load(){
 try{
   const res=await fetch('./data/downtown.json',{cache:'no-store'});if(!res.ok)throw Error('Dataset HTTP '+res.status);
   const json=await res.json();for(const element of json.elements||[]){
     if(!element.geometry)continue;const points=element.geometry.map(toWorld);const tags=element.tags||{};
     if(tags.highway){const w=tags.highway==='primary'?15:tags.highway==='service'?6:10;roads.push({p:points,w,name:tags.name||'',id:element.id});}
     else if(tags.building&&points.length>=4){
       const hRaw=Number.parseFloat(tags.height),floors=Number.parseFloat(tags['building:levels']);
       const hasHeight=Number.isFinite(hRaw)&&hRaw>0||Number.isFinite(floors)&&floors>0;
       const h=Number.isFinite(hRaw)&&hRaw>0?hRaw:Number.isFinite(floors)&&floors>0?floors*3.2:tags.level&&tags.amenity==='parking'?Number.parseFloat(tags.level)*3.2:8+element.id%23;
       const id=Math.abs(element.id||1),cx=points.reduce((s,p)=>s+p.x,0)/points.length,cz=points.reduce((s,p)=>s+p.z,0)/points.length;
       const kind=id===59516616?'landmark':id===59480517?'hotel':
         tags.amenity==='parking'||tags.building==='parking'?'parking':
         tags.building==='church'||tags.amenity==='place_of_worship'?'church':
         ['courthouse','townhall','fire_station','community_centre'].includes(tags.amenity)||tags.building==='school'?'civic':
         (h>30?'office':tags.shop||tags.amenity||h<=14?'storefront':'commercial');
       const height=kind==='hotel'&&!hasHeight?27:Math.min(90,h);
       const b={points,id,cx,cz,h:height,kind,
         color:kind==='landmark'?'#cf9579':kind==='hotel'?'#d7b596':kind==='parking'?'#b2b7ae':kind==='church'?'#c7ab95':kind==='civic'?'#d1c6b1':palette[id%palette.length],
         roof:kind==='landmark'?'#bd8c7d':kind==='hotel'?'#cbb9a5':kind==='parking'?'#9da7a3':kind==='church'?'#bda995':kind==='civic'?'#d9cdb5':roofs[id%roofs.length],
         name:tags.name||'Downtown building',estimated:!hasHeight};
       buildings.push(b);if(id===59516616)fox=b;
     }
   }
   if(!buildings.length||!roads.length)throw Error('Geometry incomplete');
   status.textContent='Downtown mini map · '+buildings.length+' buildings · '+roads.length+' roads · Detailed vector artwork';
   update();
   window.smallBakoBakeTile=(col,row)=>{
     if(!Number.isInteger(col)||!Number.isInteger(row)||col<0||col>=TILE_COLS||row<0||row>=TILE_ROWS)throw Error('Invalid tile');
     const previous={zoom:view.zoom,offsetX:camera.offsetX,offsetY:camera.offsetY};
     window.__smallBakoBaking=true;
     view.zoom=BAKE_ZOOM;
     camera.offsetX=(TILE_COLS/2-col-.5)*TILE_SIZE;
     camera.offsetY=(TILE_ROWS/2-row-.5)*TILE_SIZE;
     needsDraw=true;draw();const image=canvas.toDataURL('image/png');
     view.zoom=previous.zoom;camera.offsetX=previous.offsetX;camera.offsetY=previous.offsetY;
     window.__smallBakoBaking=false;needsDraw=true;draw();
     return image;
   };
   window.smallBakoTrafficState=()=>({roads,buildings,zoom:view.zoom,project:screen,ready:true});
   window.dispatchEvent(new Event('small-bako-roads-ready'));
   if(USE_BAKED_TILES&&!new URLSearchParams(location.search).has('bake'))loadTiles();
 }catch(error){status.textContent='Map unavailable: '+error.message+' · Try reloading';console.error(error);}
}
async function loadTiles(){
  try{
    const response=await fetch('./tiles/manifest.json',{cache:'no-store'});
    if(!response.ok)return;
    const manifest=await response.json();
    if(manifest.version!==4||manifest.tileSize!==TILE_SIZE||manifest.columns!==TILE_COLS||manifest.rows!==TILE_ROWS||manifest.zoom!==BAKE_ZOOM)return;
    const settled=await Promise.all(Array.from({length:TILE_COLS*TILE_ROWS},(_,index)=>new Promise((resolve,reject)=>{
      const col=index%TILE_COLS,row=Math.floor(index/TILE_COLS),img=new Image();
      img.onload=()=>resolve([col+','+row,img]);img.onerror=()=>reject(Error('Missing tile '+col+'-'+row));
      img.src='./tiles/'+row+'-'+col+'.png?v='+manifest.version;
    })));
    for(const [key,image] of settled)tileImages.set(key,image);
    tilesAvailable=true;
    status.textContent='Pre-rendered illustrated downtown · '+buildings.length+' buildings · '+roads.length+' roads · No AI redraws';
    update();
  }catch(error){console.warn('Tile atlas unavailable; using live illustrations',error);}
}
resize();reset();load();
})();
