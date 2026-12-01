import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const scene=new T.Scene();scene.background=new T.Color('#d9e9df');
const camera=new T.PerspectiveCamera(45,innerWidth/innerHeight,1,3000);camera.position.set(240,320,310);camera.lookAt(0,0,0);
const renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;document.querySelector('#view').append(renderer.domElement);
const ctl=new OrbitControls(camera,renderer.domElement);ctl.target.set(0,0,0);ctl.update();ctl.enableDamping=true;ctl.mouseButtons.LEFT=T.MOUSE.PAN;ctl.mouseButtons.RIGHT=T.MOUSE.ROTATE;ctl.maxPolarAngle=1.45;ctl.minDistance=60;ctl.maxDistance=1300;
scene.add(new T.HemisphereLight(0xfff7e8,0x8eaf9d,2.1));const sun=new T.DirectionalLight(0xffedcc,2.4);sun.position.set(-250,450,180);scene.add(sun);
const ground=new T.Mesh(new T.PlaneGeometry(2200,2200),new T.MeshLambertMaterial({color:0xc5d8ae}));ground.rotation.x=-Math.PI/2;ground.position.y=-.2;scene.add(ground);
const world=new T.Group(),traffic=new T.Group();scene.add(world,traffic);
const mat=c=>new T.MeshLambertMaterial({color:c,side:T.DoubleSide});
const colors=['#e9b28c','#e9d4a6','#b4cfcc','#e5c3b5','#c4d7ad','#f2dcb9','#d5b4a1','#f0d7a4'];
const asphalt=mat('#68777c'),sidewalk=mat('#e2d5bd'),lanePaint=mat('#f6e5bb'),roofPalette=['#dfd5bd','#c8b8a6','#a8b7b1','#d4c5b0'].map(mat);
const origin=[35.3741,-119.0192],latScale=111132,lonScale=111320*Math.cos(origin[0]*Math.PI/180);
const pt=g=>new T.Vector2((g.lon-origin[1])*lonScale,-(g.lat-origin[0])*latScale);
let roads=[],cars=[],pickable=[],foxPosition=null;
function clear(g){while(g.children.length){const obj=g.children[0];g.remove(obj);obj.traverse(o=>{o.geometry?.dispose();})}}
function road(points,width=10){
  roads.push(points);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=a.distanceTo(b);
    if(len<.01)continue;
    const angle=Math.atan2(b.x-a.x,b.y-a.y),cx=(a.x+b.x)/2,cz=(a.y+b.y)/2;
    const curb=new T.Mesh(new T.BoxGeometry(width+4,.19,len+1),sidewalk);
    curb.position.set(cx,.025,cz);curb.rotation.y=angle;world.add(curb);
    const surface=new T.Mesh(new T.BoxGeometry(width,.2,len),asphalt);
    surface.position.set(cx,.18,cz);surface.rotation.y=angle;world.add(surface);
    if(len>24&&width>=10&&roads.length%4===0){
      const stripeCount=Math.min(7,Math.floor(width/1.5));
      for(let side=0;side<2;side++)for(let k=0;k<stripeCount;k++){
        const across=(k-(stripeCount-1)/2)*1.5;
        const along=side===0?Math.min(8,len*.18):-Math.min(8,len*.18);
        const c=side===0?a:b;
        const mark=new T.Mesh(new T.BoxGeometry(.9,.045,2.2),lanePaint);
        mark.position.set(c.x+Math.cos(angle)*across+Math.sin(angle)*along,.305,c.y-Math.sin(angle)*across+Math.cos(angle)*along);
        mark.rotation.y=angle;world.add(mark);
      }
    }
    if(len>26&&width>=10){
      const dashCount=Math.floor(len/19);
      for(let k=0;k<dashCount;k++){
        const dash=new T.Mesh(new T.BoxGeometry(.25,.03,5),lanePaint);
        const offset=(k+.5)*len/dashCount-len/2;
        dash.position.set(cx+Math.sin(angle)*offset,.30,cz+Math.cos(angle)*offset);
        dash.rotation.y=angle;world.add(dash);
      }
    }
  }
}
function building(points,h,name,color){
  if(points.length<4)return;
  const shape=new T.Shape();
  shape.moveTo(points[0].x,-points[0].y);
  points.slice(1).forEach(p=>shape.lineTo(p.x,-p.y));
  const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});
  g.rotateX(-Math.PI/2);
  const id=Math.abs(Math.floor(points[0].x*3+points[0].y*7));
  const walls=mat(color),roof=roofPalette[id%roofPalette.length];
  const m=new T.Mesh(g,[roof,walls]);
  m.position.y=.18;m.userData.name=name;m.userData.isBuilding=true;world.add(m);pickable.push(m);
  // A small rooftop mechanical unit adds a recognizable miniature silhouette.
  if(h>12&&points.length>=5){
    const xs=points.map(p=>p.x),zs=points.map(p=>p.y);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    if(maxX-minX>15&&maxZ-minZ>15){
      const unit=new T.Mesh(new T.BoxGeometry(4,2.5,4),mat('#aab4aa'));
      unit.position.set((minX+maxX)/2,h+1.5,(minZ+maxZ)/2);
      world.add(unit);
    }
  }
}
const glass=mat('#658d9a'),frameMaterial=mat('#f4e8d2'),theaterRed=mat('#a54e4a'),theaterGold=mat('#e9c679');
function boxPart(parent,w,h,d,x,y,z,material){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function labelSprite(message){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff4d9';ctx.fillRect(0,0,512,128);
  ctx.strokeStyle='#b77c58';ctx.lineWidth=9;ctx.strokeRect(6,6,500,116);
  ctx.fillStyle='#683d36';ctx.font='bold 48px system-ui';ctx.textAlign='center';
  ctx.fillText(message,256,82);
  const texture=new T.CanvasTexture(canvas);
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false}));
  sprite.scale.set(43,11,1);return sprite;
}
function foxTheater(points,h){
  // The location and footprint come from OSM way 59516616.
  // The façade and marquee are an artistic interpretation, not a surveyed 3D model.
  const xs=points.map(p=>p.x),zs=points.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
  const frontage=Math.min(24,maxX-minX-2);
  if(frontage<5)return;
  boxPart(world,frontage,Math.min(h,13),1.3,cx,Math.min(h,13)/2+.2,minZ-.7,frameMaterial);
  for(let i=-2;i<=2;i++)boxPart(world,2.5,5,.5,cx+i*frontage/6,4,minZ-1.55,glass);
  boxPart(world,frontage+3,1.7,4,cx,8.2,minZ-3.3,theaterRed);
  boxPart(world,frontage+4,.6,4.3,cx,9.2,minZ-3.3,theaterGold);
  const sign=labelSprite('FOX THEATER');
  sign.position.set(cx,16,minZ-4.2);world.add(sign);
}
function windows(points,h,id){
  if(h<9||id%3!==0)return;
  // Simple repeating windows on one street-facing edge; limit to keep the scene fast.
  const a=points[0],b=points[1];if(!b)return;
  const length=a.distanceTo(b);if(length<12)return;
  const count=Math.min(7,Math.floor(length/6)),floors=Math.min(7,Math.floor(h/4));
  const dx=(b.x-a.x)/length,dz=(b.y-a.y)/length;
  const normalX=-dz,normalZ=dx;
  for(let floor=1;floor<=floors;floor++)for(let k=1;k<=count;k++){
    const t=k/(count+1),x=a.x+(b.x-a.x)*t,z=a.y+(b.y-a.y)*t;
    const pane=boxPart(world,2.2,1.9,.18,x+normalX*.22,floor*3.6,z+normalZ*.22,glass);
    pane.rotation.y=Math.atan2(dx,dz);
  }
}
function tree(x,z){const stem=new T.Mesh(new T.CylinderGeometry(.45,.65,3,5),mat('#927756'));stem.position.set(x,1.5,z);const top=new T.Mesh(new T.IcosahedronGeometry(3.4,0),mat('#5a9f72'));top.position.set(x,5,z);world.add(stem,top)}
function demo(){for(let i=-5;i<=5;i++){road([new T.Vector2(i*80,-500),new T.Vector2(i*80,500)],11);road([new T.Vector2(-500,i*80),new T.Vector2(500,i*80)],11)}for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){let s=Math.abs(i*41+j*67),x=i*80+17,z=j*80+17;if(s%11===0){tree(x+15,z+15);continue}building([new T.Vector2(x,z),new T.Vector2(x+40,z),new T.Vector2(x+40,z+39),new T.Vector2(x,z+39),new T.Vector2(x,z)],9+s%28,'Illustrative demo building',colors[s%colors.length])}}
function makeCars(){clear(traffic);cars=[];roads.filter(r=>r.length>1).slice(0,75).forEach((points,i)=>{const m=new T.Group();const body=new T.Mesh(new T.BoxGeometry(4,2,7),mat(['#e7a75e','#f6f0dc','#db7772','#79b7bb'][i%4]));body.position.y=2;const roof=new T.Mesh(new T.BoxGeometry(3,1.5,3),mat('#c6dce0'));roof.position.y=3.6;m.add(body,roof);traffic.add(m);cars.push({m,points,t:(i*.173)%1,speed:.00003+i%5*.000009})})}
function render(elements){let buildings=0;for(const e of elements){if(!e.geometry)continue;const p=e.geometry.map(pt),t=e.tags||{};if(t.highway)road(p,t.highway==='primary'?15:t.highway==='service'?6:10);else if(t.building){let h=parseFloat(t.height)||parseFloat(t['building:levels'])*3.2||8+e.id%23;building(p,Math.min(90,h),t.name||'Downtown building',colors[e.id%colors.length]);if(e.id===59516616){foxTheater(p,Math.min(90,h));const xs=p.map(q=>q.x),zs=p.map(q=>q.y);foxPosition=new T.Vector3((Math.min(...xs)+Math.max(...xs))/2,0,(Math.min(...zs)+Math.max(...zs))/2);}else windows(p,Math.min(90,h),e.id);buildings++}}if(!buildings||!roads.length)throw Error('Incomplete map data');for(let i=0;i<65;i++)tree(Math.sin(i*73)*490,Math.cos(i*31)*490);return buildings}
const query='[out:json][timeout:35];(way["building"](35.3690,-119.0265,35.3792,-119.0115);way["highway"~"^(primary|secondary|tertiary|residential|service|unclassified|living_street|pedestrian)$"](35.3690,-119.0265,35.3792,-119.0115););out geom;';
function showDemo(message){pickable=[];foxPosition=null;clear(world);clear(traffic);roads=[];cars=[];demo();makeCars();document.querySelector('#status').textContent=message}
async function load(){
  showDemo('Loading real Bakersfield map…');
  try {
    const response=await fetch('./data/downtown.json',{cache:'no-store'});
    if(!response.ok)throw Error('Local downtown dataset not published yet');
    const data=await response.json();
    if(!data.elements?.length)throw Error('Local dataset empty');
    pickable=[];foxPosition=null;clear(world);clear(traffic);roads=[];cars=[];
    const count=render(data.elements);
    makeCars();
    document.querySelector('#status').textContent='Real downtown data: '+count+' buildings · '+roads.length+' roads';
  }catch(err){
    console.warn('Local map not available',err);
    showDemo('Starter city — waiting for real downtown dataset. '+err.message);
  }
}

window.addEventListener('error',e=>{document.querySelector('#status').textContent='Map error: '+e.message});

const raycaster=new T.Raycaster(),pointer=new T.Vector2();
const information=document.querySelector('#selection');
let pointerDown=null;
renderer.domElement.addEventListener('pointerdown',event=>{pointerDown={x:event.clientX,y:event.clientY}});
renderer.domElement.addEventListener('pointerup',event=>{
  if(!pointerDown||Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y)>6)return;
  const rect=renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(pickable,false)[0];
  if(hit){information.textContent=hit.object.userData.name||'Downtown building';information.hidden=false;}
});
document.querySelector('#fox').onclick=()=>{
  if(!foxPosition){information.textContent='Fox Theater not found in current map data';information.hidden=false;return;}
  ctl.target.copy(foxPosition);camera.position.copy(foxPosition).add(new T.Vector3(85,120,135));ctl.update();
  information.textContent='Majestic Fox Theater · 2001 H Street';information.hidden=false;
};
document.querySelector('#retry').onclick=load;document.querySelector('#reset').onclick=()=>{camera.position.set(240,320,310);ctl.target.set(0,0,0);ctl.update()};document.querySelector('#cars').onclick=e=>{traffic.visible=!traffic.visible;e.target.textContent=traffic.visible?'🚙 Hide cars':'🚙 Show cars'};document.querySelector('#plus').onclick=()=>{camera.position.sub(ctl.target).multiplyScalar(.8).add(ctl.target)};document.querySelector('#minus').onclick=()=>{camera.position.sub(ctl.target).multiplyScalar(1.25).add(ctl.target)};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
let prev=performance.now();function frame(now){requestAnimationFrame(frame);const dt=Math.min(now-prev,50);prev=now;if(traffic.visible)for(const c of cars){c.t=(c.t+dt*c.speed)%1;const f=(c.points.length-1)*c.t,i=Math.min(Math.floor(f),c.points.length-2),a=c.points[i],b=c.points[i+1],q=f-i;c.m.position.set(a.x+(b.x-a.x)*q,0,a.y+(b.y-a.y)*q);c.m.rotation.y=Math.atan2(b.x-a.x,b.y-a.y)}ctl.update();renderer.render(scene,camera)}requestAnimationFrame(frame);load();