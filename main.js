import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const scene=new T.Scene();scene.background=new T.Color('#d9e9df');
const camera=new T.PerspectiveCamera(45,innerWidth/innerHeight,1,3000);camera.position.set(240,320,310);camera.lookAt(0,0,0);
const renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;document.querySelector('#view').append(renderer.domElement);
const ctl=new OrbitControls(camera,renderer.domElement);ctl.target.set(0,0,0);ctl.update();ctl.enableDamping=true;ctl.mouseButtons.LEFT=T.MOUSE.PAN;ctl.mouseButtons.RIGHT=T.MOUSE.ROTATE;ctl.maxPolarAngle=1.45;ctl.minDistance=60;ctl.maxDistance=1300;
scene.add(new T.HemisphereLight(0xffffff,0x9bb38d,2.4));const sun=new T.DirectionalLight(0xffedcc,2.4);sun.position.set(-250,450,180);scene.add(sun);
const ground=new T.Mesh(new T.PlaneGeometry(2200,2200),new T.MeshLambertMaterial({color:0xb4d5a7}));ground.rotation.x=-Math.PI/2;ground.position.y=-.2;scene.add(ground);
const world=new T.Group(),traffic=new T.Group();scene.add(world,traffic);
const colors=['#e9b28c','#e9d4a6','#b4cfcc','#e5c3b5','#c4d7ad','#f2dcb9'];
const mat=c=>new T.MeshLambertMaterial({color:c,side:T.DoubleSide});
const origin=[35.3741,-119.0192],latScale=111132,lonScale=111320*Math.cos(origin[0]*Math.PI/180);
const pt=g=>new T.Vector2((g.lon-origin[1])*lonScale,-(g.lat-origin[0])*latScale);
let roads=[],cars=[];
function clear(g){while(g.children.length){const obj=g.children[0];g.remove(obj);obj.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())})}}
function road(points,width=10){roads.push(points);for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],len=a.distanceTo(b);if(len<.01)continue;const mesh=new T.Mesh(new T.BoxGeometry(width,.16,len),mat('#73878b'));mesh.position.set((a.x+b.x)/2,.05,(a.y+b.y)/2);mesh.rotation.y=Math.atan2(b.x-a.x,b.y-a.y);world.add(mesh)}}
function building(points,h,name,color){if(points.length<4)return;const shape=new T.Shape();shape.moveTo(points[0].x,-points[0].y);points.slice(1).forEach(p=>shape.lineTo(p.x,-p.y));const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new T.Mesh(g,[mat(color),mat('#eee5d0')]);m.position.y=.15;m.userData.name=name;world.add(m)}
function tree(x,z){const stem=new T.Mesh(new T.CylinderGeometry(.45,.65,3,5),mat('#927756'));stem.position.set(x,1.5,z);const top=new T.Mesh(new T.IcosahedronGeometry(3.4,0),mat('#5a9f72'));top.position.set(x,5,z);world.add(stem,top)}
function demo(){for(let i=-5;i<=5;i++){road([new T.Vector2(i*80,-500),new T.Vector2(i*80,500)],11);road([new T.Vector2(-500,i*80),new T.Vector2(500,i*80)],11)}for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){let s=Math.abs(i*41+j*67),x=i*80+17,z=j*80+17;if(s%11===0){tree(x+15,z+15);continue}building([new T.Vector2(x,z),new T.Vector2(x+40,z),new T.Vector2(x+40,z+39),new T.Vector2(x,z+39),new T.Vector2(x,z)],9+s%28,'Illustrative demo building',colors[s%colors.length])}}
function makeCars(){clear(traffic);cars=[];roads.filter(r=>r.length>1).slice(0,75).forEach((points,i)=>{const m=new T.Group();const body=new T.Mesh(new T.BoxGeometry(4,2,7),mat(['#e7a75e','#f6f0dc','#db7772','#79b7bb'][i%4]));body.position.y=2;const roof=new T.Mesh(new T.BoxGeometry(3,1.5,3),mat('#c6dce0'));roof.position.y=3.6;m.add(body,roof);traffic.add(m);cars.push({m,points,t:(i*.173)%1,speed:.00003+i%5*.000009})})}
function render(elements){let buildings=0;for(const e of elements){if(!e.geometry)continue;const p=e.geometry.map(pt),t=e.tags||{};if(t.highway)road(p,t.highway==='primary'?15:t.highway==='service'?6:10);else if(t.building){let h=parseFloat(t.height)||parseFloat(t['building:levels'])*3.2||8+e.id%23;building(p,Math.min(90,h),t.name||'Downtown building',colors[e.id%colors.length]);buildings++}}if(!buildings||!roads.length)throw Error('Incomplete map data');for(let i=0;i<65;i++)tree(Math.sin(i*73)*490,Math.cos(i*31)*490);return buildings}
const query='[out:json][timeout:35];(way["building"](35.3690,-119.0265,35.3792,-119.0115);way["highway"~"^(primary|secondary|tertiary|residential|service|unclassified|living_street|pedestrian)$"](35.3690,-119.0265,35.3792,-119.0115););out geom;';
function showDemo(message){clear(world);clear(traffic);roads=[];cars=[];demo();makeCars();document.querySelector('#status').textContent=message}
async function load(){
  showDemo('Showing starter miniature while real downtown map loads…');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const endpoints=['https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter'];
    let data=null;
    for(const endpoint of endpoints){
      try{
        const response=await fetch(endpoint,{method:'POST',body:'data='+encodeURIComponent(query),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:controller.signal});
        if(response.ok){data=await response.json();break}
      }catch(err){console.warn('OSM endpoint failed',err)}
    }
    if(!data?.elements?.length)throw Error('OpenStreetMap API unavailable');
    clear(world);clear(traffic);roads=[];cars=[];
    const count=render(data.elements);
    makeCars();
    document.querySelector('#status').textContent='Real downtown data: '+count+' buildings · '+roads.length+' roads';
  }catch(err){
    console.warn('Keeping starter city',err);
    showDemo('Starter city visible — real OSM data unavailable. Retry later.');
  }finally{clearTimeout(timeout)}
}
window.addEventListener('error',e=>{document.querySelector('#status').textContent='Map error: '+e.message});

document.querySelector('#retry').onclick=load;document.querySelector('#reset').onclick=()=>{camera.position.set(240,320,310);ctl.target.set(0,0,0);ctl.update()};document.querySelector('#cars').onclick=e=>{traffic.visible=!traffic.visible;e.target.textContent=traffic.visible?'🚙 Hide cars':'🚙 Show cars'};document.querySelector('#plus').onclick=()=>{camera.position.sub(ctl.target).multiplyScalar(.8).add(ctl.target)};document.querySelector('#minus').onclick=()=>{camera.position.sub(ctl.target).multiplyScalar(1.25).add(ctl.target)};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
let prev=performance.now();function frame(now){requestAnimationFrame(frame);const dt=Math.min(now-prev,50);prev=now;if(traffic.visible)for(const c of cars){c.t=(c.t+dt*c.speed)%1;const f=(c.points.length-1)*c.t,i=Math.min(Math.floor(f),c.points.length-2),a=c.points[i],b=c.points[i+1],q=f-i;c.m.position.set(a.x+(b.x-a.x)*q,0,a.y+(b.y-a.y)*q);c.m.rotation.y=Math.atan2(b.x-a.x,b.y-a.y)}ctl.update();renderer.render(scene,camera)}requestAnimationFrame(frame);load();