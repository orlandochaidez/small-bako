/* Small Bako v1.1: independent animated overlay. All cars are simulated, not live traffic. */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('trafficLayer'),ctx=canvas?.getContext('2d');
if(!ctx)return;
let actors=[],running=true,last=0,started=false,w=0,h=0,dpr=1;
const btn=document.getElementById('trafficToggle');
const colors=['#f2b380','#a8bfce','#f4eee0','#bd7771','#7ea68e'];
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
}
function initialize(){
 const state=window.smallBakoTrafficState?.();if(!state?.ready)return;
 const pieces=[];
 for(let k=0;k<state.roads.length;k++){
  const road=state.roads[k];if(road.w<9)continue;
  for(let j=1;j<road.p.length;j++){
    const a=road.p[j-1],b=road.p[j],len=Math.hypot(b.x-a.x,b.z-a.z);
    if(len>28&&len<900)pieces.push({a,b,len,seed:k*31+j*7,oneWay:road.oneWay,oneWayDirection:road.oneWayDirection||1});
  }
 }
 // Deterministic selection, avoiding random changes on reload.
 pieces.sort((a,b)=>(a.seed*73%997)-(b.seed*73%997));
 actors=pieces.slice(0,Math.min(65,pieces.length)).map((p,i)=>({
  ...p,t:(i*0.61803398875)%1,direction:p.oneWay?p.oneWayDirection:(i%3===0?-1:1),
  speed:6+(i*17%13),color:colors[i%colors.length]
 }));
 started=true;
}
function drawCar(a,project,zoom){
 const t=a.t,wx=a.a.x+(a.b.x-a.a.x)*t,wz=a.a.z+(a.b.z-a.a.z)*t;
 const p=project(wx,wz,0);
 if(p.x < -25||p.x>w+25||p.y < -25||p.y>h+25)return;
 const q=project(wx+(a.b.x-a.a.x)/a.len*a.direction,wz+(a.b.z-a.a.z)/a.len*a.direction,0);
 const angle=Math.atan2(q.y-p.y,q.x-p.x);
 const length=Math.max(3.4,5.7*zoom),wide=Math.max(1.9,2.9*zoom);
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
 ctx.fillStyle='#1f3c3555';ctx.beginPath();ctx.ellipse(1.1,1.8,length*.75,wide*.85,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=a.color;ctx.strokeStyle='#5e7068';ctx.lineWidth=.65;
 ctx.fillRect(-length/2,-wide/2,length,wide);ctx.strokeRect(-length/2,-wide/2,length,wide);
 ctx.fillStyle='#547f8b';ctx.fillRect(-length*.17,-wide*.36,length*.32,wide*.72);
 ctx.fillStyle='#f8e9c2';ctx.fillRect(length*.43,-wide*.34,.7,wide*.25);
 ctx.restore();
}
function tick(now){
 requestAnimationFrame(tick);
 if(document.hidden||!running){last=now;return;}
 // Vehicle animation uses 30 fps; map interactions keep more CPU/GPU time.
 if(last&&now-last<32)return;
 const state=window.smallBakoTrafficState?.();
 if(!state?.ready||!started){last=now;return;}
 const elapsed=Math.min(0.07,Math.max(0,(now-last)/1000||0));last=now;
 ctx.clearRect(0,0,w,h);
 if(state.zoom<.36)return;
 for(const a of actors){a.t=(a.t+a.direction*elapsed*a.speed/a.len+1)%1;drawCar(a,state.project,state.zoom);}
}
btn?.addEventListener('click',()=>{
 running=!running;btn.textContent=running?'🚗 Hide moving cars':'🚗 Show moving cars';
 btn.setAttribute('aria-pressed',String(running));
 if(running)last=performance.now();else ctx.clearRect(0,0,w,h);
});
window.addEventListener('resize',resize);
window.addEventListener('small-bako-roads-ready',initialize);
resize();initialize();
if(matchMedia('(prefers-reduced-motion: reduce)').matches){
 running=false;
 if(btn){btn.textContent='🚗 Show moving cars';btn.setAttribute('aria-pressed','false');}
}
requestAnimationFrame(tick);
})();
