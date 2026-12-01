/* Small Bako miniature weather effects.
 * Decorative clouds / rain are driven by the Open-Meteo downtown conditions,
 * NOT per-street radar or detected cloud positions. No external image assets.
 * The separate radar link offers real geographical precipitation information. */
(()=>{
'use strict';
const canvas=document.getElementById('weatherFxLayer');
if(!canvas)return;
const ctx=canvas.getContext('2d');
if(!ctx)return;
const modes=[...document.querySelectorAll('[data-weather-mode]')];
const note=document.getElementById('weatherFxNote');
let mode='live',weather=window.smallBakoWeather||null;
let w=0,h=0,dpr=1,clock=0,last=0,needsDraw=true;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const frac=n=>n-Math.floor(n);
const random=n=>frac(Math.sin(n*127.1+78.233)*43758.5453123);
const wrap=(v,size)=>((v+size/2)%size+size)%size-size/2;
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);needsDraw=true;
}
function isNight(){
 if(weather)return !weather.isDay;
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 return hour<7||hour>=18;
}
function conditions(){
 if(mode==='off')return {cloud:0,rain:0,snow:0,fog:false,night:false,wind:0,dir:285};
 if(mode==='clouds')return {cloud:72,rain:0,snow:0,fog:false,night:isNight(),wind:8,dir:285};
 if(mode==='rain')return {cloud:92,rain:1,snow:0,fog:false,night:isNight(),wind:9,dir:285};
 if(!weather)return {cloud:0,rain:0,snow:0,fog:false,night:isNight(),wind:0,dir:285};
 const code=weather.code;
 const rainy=([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(code));
 const snowy=([71,73,75,77,85,86].includes(code));
 const rain=rainy?clamp(Math.max(.28,(weather.rain||0)+(weather.showers||0)+(weather.precipitation||0)),.22,3):0;
 const snow=snowy?clamp(Math.max(.24,weather.snowfall||0),.22,2):0;
 return {
  cloud:clamp(Math.max(weather.cloudCover||0,rain||snow?75:0),0,100),
  rain,snow,fog:code===45||code===48,
  night:!weather.isDay,
  wind:clamp(weather.windSpeed||0,0,55),
  dir:weather.windDirection||0
 };
}
function select(next){
 mode=next;
 for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.weatherMode===mode));
 if(note){
  note.textContent=mode==='live'?'LIVE · Effects follow Bakersfield weather estimates, not exact cloud locations.':
   mode==='off'?'Map effects off.':
   'PREVIEW ONLY · '+(mode==='rain'?'Rain':'Clouds')+' are simulated, not current conditions.';
 }
 needsDraw=true;
}
function cloud(seed,p,size,night,opacity){
 const x=p.x,y=p.y;
 ctx.save();ctx.globalAlpha=opacity;
 ctx.shadowColor=night?'#b9cfdb30':'#57778736';
 ctx.shadowBlur=size*.24;
 ctx.fillStyle=night?'#bbcbd4':'#f4f9fa';
 // Soft, deliberately illustrated cloud silhouette, no raster/satellite texture.
 ctx.beginPath();ctx.ellipse(x,y+size*.13,size*.66,size*.24,-.08,0,Math.PI*2);ctx.fill();
 ctx.beginPath();ctx.ellipse(x-size*.29,y,size*.36,size*.26,-.1,0,Math.PI*2);ctx.fill();
 ctx.beginPath();ctx.ellipse(x+size*.07,y-size*.10,size*.42,size*.36,.05,0,Math.PI*2);ctx.fill();
 ctx.beginPath();ctx.ellipse(x+size*.35,y+size*.015,size*.31,size*.22,.14,0,Math.PI*2);ctx.fill();
 ctx.shadowBlur=0;ctx.fillStyle=night?'#e6eff35c':'#ffffff80';
 ctx.beginPath();ctx.ellipse(x-size*.05,y-size*.18,size*.29,size*.14,-.16,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
function rainAt(p,size,seed,time,power,windDir,snow){
 const count=clamp(Math.round(16*power),8,42);
 const dx=clamp(Math.cos(windDir)*1.3,-2.2,2.2);
 ctx.save();ctx.lineWidth=snow?0:Math.max(1,Math.min(2,1.05*dpr));
 ctx.strokeStyle='rgba(50,126,174,.54)';
 ctx.fillStyle='rgba(249,253,255,.83)';
 ctx.beginPath();
 for(let j=0;j<count;j++){
  const u=random(seed*131+j*17),v=random(seed*83+j*37);
  const falling=frac(v+time*(snow?.17:.9)+j*.09);
  const x=p.x+(u-.5)*size*2.7+dx*falling*size*.24;
  const y=p.y+falling*size*3.6+size*.12;
  if(x<0||x>w||y<0||y>h)continue;
  if(snow){ctx.moveTo(x+2,y);ctx.arc(x,y,1.2+random(j*5+seed)*1.8,0,Math.PI*2);}
  else{ctx.moveTo(x,y);ctx.lineTo(x-2.3-dx*2,y+7.5+power*2);}
 }
 if(snow)ctx.fill();else ctx.stroke();
 ctx.restore();
}
function fogBands(time,opacity){
 ctx.save();
 ctx.fillStyle='rgba(234,246,242,'+opacity.toFixed(3)+')';
 ctx.fillRect(0,0,w,h);
 for(let i=0;i<4;i++){
  const y=h*(.18+i*.24)+Math.sin(time*.16+i)*15;
  const gradient=ctx.createLinearGradient(0,y-68,0,y+68);
  gradient.addColorStop(0,'rgba(244,251,250,0)');
  gradient.addColorStop(.5,'rgba(244,251,250,.13)');
  gradient.addColorStop(1,'rgba(244,251,250,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,y-68,w,136);
 }
 ctx.restore();
}
function draw(){
 needsDraw=false;ctx.clearRect(0,0,w,h);
 const c=conditions();
 if(mode==='off')return;
 const map=window.smallBakoTrafficState?.();
 if(!map?.ready)return;
 if(c.night){
  ctx.fillStyle='rgba(18,36,60,.14)';ctx.fillRect(0,0,w,h);
 }
 if(c.fog)fogBands(clock,.13);
 if(c.cloud<6 && !c.rain && !c.snow)return;
 const zoom=map.zoom,rad=c.dir*Math.PI/180;
 // Meter-space drift follows the direction wind blows TOWARD. Cloud placement
 // is art-directed and deterministic; it is not a claimed radar geolocation.
 const east=-Math.sin(rad)*c.wind*.44704*.20;
 const south=Math.cos(rad)*c.wind*.44704*.20;
 const total=Math.min(34,Math.ceil(c.cloud/4)+5);
 const visible=[];
 // Cover the whole connected Downtown → Brundage corridor, about 4.8 km.
 // Two deterministic anchor clouds make the preview visible in both districts.
 for(let i=0;i<total;i++){
  const baseX=i<2?0:(random(i*2+1)-.5)*2700;
  const baseZ=i===0?0:i===1?2200:700+(random(i*2+2)-.5)*4800;
  const x=wrap(baseX+east*clock,3100);
  const z=700+wrap(baseZ-700+south*clock,4800);
  const size=clamp(zoom*(86+random(i*13)*65),24,250);
  const shadow=map.project(x,z,0);
  const sky=map.project(x,z,55+random(i*7)*35);
  if(sky.x+size<-30||sky.x-size>w+30||sky.y+size<-30||sky.y-size>h+30)continue;
  const opacity=clamp((c.cloud/100)*(.48+random(i*11)*.28),.16,.69);
  // Clouds cast soft miniature shadows onto the town.
  ctx.save();ctx.globalAlpha=opacity*.45;
  ctx.fillStyle='#455a5870';
  ctx.beginPath();ctx.ellipse(shadow.x+size*.08,shadow.y+size*.15,size*.72,size*.29,-.2,0,Math.PI*2);ctx.fill();ctx.restore();
  cloud(i,sky,size,c.night,opacity);
  visible.push({p:sky,size,seed:i});
 }
 if(c.rain||c.snow){
  const power=c.rain||c.snow;
  for(const b of visible)rainAt(b.p,b.size,b.seed,clock,power,rad,!!c.snow);
 }
}
function frame(now){
 requestAnimationFrame(frame);
 if(document.hidden)return;
 if(!needsDraw && now-last<33)return;
 const dt=Math.min(.06,Math.max(0,(now-last)/1000||0));last=now;
 if(!reduced.matches)clock+=dt;
 if(!reduced.matches||needsDraw)draw();
}
for(const button of modes)button.addEventListener('click',()=>select(button.dataset.weatherMode));
window.addEventListener('small-bako-weather-changed',e=>{weather=e.detail;needsDraw=true;});
window.addEventListener('small-bako-roads-ready',()=>{needsDraw=true;});
window.addEventListener('small-bako-view-changed',()=>{needsDraw=true;});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{needsDraw=true;last=performance.now();});
resize();select('live');requestAnimationFrame(frame);
})();