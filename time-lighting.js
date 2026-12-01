/* Small Bako local-time lighting — all colors and light glows are illustration.
 * Auto uses Bakersfield clock + same-day Open-Meteo sunrise/sunset estimates.
 * Does not claim measured streetlight placement or a live camera/sky image.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const canvas=document.getElementById('lightingLayer');
const ctx=canvas?.getContext('2d');
const note=document.getElementById('lightingNote');
const buttons=[...document.querySelectorAll('[data-lighting-mode]')];
if(!canvas||!ctx||!buttons.length)return;
const zone='America/Los_Angeles';
const zoneClock=new Intl.DateTimeFormat('en-US',{
 timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Pre-render one tiny streetlight glow rather than making dozens of gradients
// during every pan/zoom. Decorative lamps still follow mapped road points.
const glowSprite=document.createElement('canvas');
glowSprite.width=64;glowSprite.height=64;
const glowContext=glowSprite.getContext('2d');
if(glowContext){
 const glow=glowContext.createRadialGradient(32,32,1,32,32,32);
 glow.addColorStop(0,'rgba(255,230,151,.40)');
 glow.addColorStop(.36,'rgba(255,197,119,.13)');
 glow.addColorStop(1,'rgba(255,171,94,0)');
 glowContext.fillStyle=glow;glowContext.fillRect(0,0,64,64);
}
const modes=['auto','day','sunset','night'];
let mode='auto',w=innerWidth,h=innerHeight,dpr=1;
let pending=false,lamps=[],current={night:0,dusk:0,source:'clock estimate',time:''};
try{
 const m=localStorage.getItem('small-bako-lighting-mode');
 if(modes.includes(m))mode=m;
}catch{}
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);
 schedule();
}
function cityTime(date=new Date()){
 const parts=Object.fromEntries(zoneClock.formatToParts(date).map(x=>[x.type,x.value]));
 const h=Number(parts.hour),min=Number(parts.minute);
 const dateKey=[parts.year,parts.month,parts.day].join('-');
 return {minutes:h*60+min,hour:h,dateKey,
  label:String(h%12||12)+':'+String(min).padStart(2,'0')+' '+(h>=12?'PM':'AM')};
}
function minsFromIso(time){
 const match=typeof time==='string'&&time.match(/T(\d{2}):(\d{2})/);
 return match?Number(match[1])*60+Number(match[2]):null;
}
function autoLighting(now=cityTime()){
 const sun=window.smallBakoSunTimes;
 const hasSun=!!(sun?.date===now.dateKey&&
  Number.isFinite(minsFromIso(sun.sunrise))&&Number.isFinite(minsFromIso(sun.sunset)));
 // Clock fallback is approximate; not a claimed accurate astronomical calculation.
 const rise=hasSun?minsFromIso(sun.sunrise):7*60;
 const set=hasSun?minsFromIso(sun.sunset):18*60;
 const t=now.minutes;
 const transition=40;
 const night=t<rise-transition||t>=set+transition?1
  :t<rise+transition?1-(t-(rise-transition))/(transition*2)
  :t>=set-transition?(t-(set-transition))/(transition*2):0;
 const dusk=t>=set-80&&t<=set+35?
  clamp(1-Math.abs(t-(set-15))/75,0,1):0;
 const dawn=t>=rise-35&&t<=rise+45?
  clamp(1-Math.abs(t-(rise+3))/50,0,1):0;
 return {night:clamp(night,0,1),dusk:Math.max(dusk,dawn*.5),
  source:hasSun?'today’s Open-Meteo sunrise/sunset':'approximate local clock',time:now.label};
}
function updateLights(){
 const state=window.smallBakoTrafficState?.();
 if(!state?.ready)return;
 const candidates=[];
 for(const road of state.roads){
  if(!['primary','secondary','tertiary','residential','unclassified'].includes(road.kind))continue;
  const pts=road.p;if(!Array.isArray(pts)||pts.length<2)continue;
  if(road.id%4!==0)continue;
  const a=pts[0],b=pts[Math.floor(pts.length/2)];
  candidates.push({x:(a.x+b.x)*.5,z:(a.z+b.z)*.5});
 }
 // Scene lighting is decoration at road locations, not surveyed lamp inventory.
 lamps=candidates.slice(0,180);
 schedule();
}
function draw(){
 pending=false;
 ctx.clearRect(0,0,w,h);
 const state=window.smallBakoTrafficState?.();
 const base=autoLighting();
 current=mode==='auto'?base:mode==='day'?
  {night:0,dusk:0,source:'illustration preview',time:base.time}:mode==='sunset'?
  {night:.26,dusk:1,source:'illustration preview',time:base.time}:
  {night:1,dusk:.06,source:'illustration preview',time:base.time};
 if(current.dusk>.01){
  ctx.fillStyle='rgba(255,159,89,'+(current.dusk*.17).toFixed(3)+')';
  ctx.fillRect(0,0,w,h);
 }
 if(current.night>.01){
  const dark=clamp(current.night*.57,0,.58);
  ctx.fillStyle='rgba(15,30,60,'+dark.toFixed(3)+')';
  ctx.fillRect(0,0,w,h);
 }
 if(current.night>.20&&state?.ready){
  let drawn=0;
  for(const p of lamps){
   if(drawn>=85)break;
   const q=state.project(p.x,p.z,0);
   if(!q||q.x<-40||q.x>w+40||q.y<-40||q.y>h+40)continue;
   drawn++;
   const radius=clamp(10+state.zoom*8,10,26);
   if(glowContext){
    ctx.globalAlpha=current.night;
    ctx.drawImage(glowSprite,q.x-radius,q.y-radius,radius*2,radius*2);
   }
  }
  ctx.globalAlpha=1;
 }
 const label=mode==='auto'?'Auto':'Preview '+mode[0].toUpperCase()+mode.slice(1);
 const description=label+' · Bakersfield '+base.time+
  (mode==='auto'?' · '+base.source:' · creative preview, not current conditions');
 if(note&&note.textContent!==description)note.textContent=description;
}
function schedule(){
 if(pending)return;pending=true;requestAnimationFrame(draw);
}
function setMode(newMode){
 if(!modes.includes(newMode))return;
 mode=newMode;
 for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.lightingMode===mode));
 try{localStorage.setItem('small-bako-lighting-mode',mode);}catch{}
 schedule();
}
for(const btn of buttons)btn.addEventListener('click',()=>setMode(btn.dataset.lightingMode));
window.addEventListener('resize',resize);
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',updateLights);
window.addEventListener('small-bako-sun-changed',schedule);
window.addEventListener('small-bako-weather-changed',schedule);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
window.smallBakoLightingState=()=>({mode,night:current.night,dusk:current.dusk,source:current.source,
 cityTime:cityTime().label,lamps:lamps.length});
resize();setMode(mode);updateLights();
setInterval(()=>{if(!document.hidden)schedule();},60000);
})();