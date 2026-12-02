/* Small Bako Color Studio — entirely illustrative color treatments.
 * Keeps all official GIS zoning classes, GET agency route colors, parcel
 * boundaries and real locations UNCHANGED. No extra data download or tile bake.
 */
(()=>{
'use strict';
if(new URLSearchParams(location.search).has('bake'))return;
const base=document.getElementById('map');
const accent=document.getElementById('colorAccentLayer');
const ctx=accent?.getContext('2d');
const toggle=document.getElementById('colorsToggle');
const studio=document.getElementById('colorStudio');
const done=document.getElementById('colorsDone');
const slider=document.getElementById('colorStrength');
const value=document.getElementById('colorStrengthValue');
const accentSwitch=document.getElementById('colorAccents');
const buttons=[...document.querySelectorAll('[data-color-theme]')];
const weather=document.getElementById('bakoLive');
const weatherCollapse=document.getElementById('liveCollapse');
const zoningDone=document.getElementById('zoningDone');
if(!base||!accent||!ctx||!toggle||!studio||!slider||!value||!accentSwitch||!buttons.length)return;

const PALETTES={
 classic:{name:'Classic',roofs:[]},
 pop:{name:'Color Pop',roofs:['#f09b83','#e5be70','#8bc6b0','#8cbece','#c3a2ce','#efb4be','#c0d77e']},
 golden:{name:'Golden',roofs:['#dd9472','#e6c37b','#d4a173','#c5c686','#e8b18e','#c6ad97']},
 pastel:{name:'Pastel',roofs:['#e2b3c2','#bbd3b8','#b6cfea','#e8d3a4','#d2bfdf','#b5d9d0']}
};
const KEY='small-bako-color-studio-v1';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
let theme='pop',strength=70,accents=true,open=false,queued=false,ready=false;
let w=0,h=0,dpr=1,rendered=0,drawnLast=0,filter='none';
try{
 const stored=JSON.parse(localStorage.getItem(KEY)||'null');
 if(stored&&typeof stored==='object'){
  if(Object.hasOwn(PALETTES,stored.theme))theme=stored.theme;
  if(Number.isFinite(stored.strength))strength=clamp(Math.round(stored.strength/5)*5,0,100);
  if(typeof stored.accents==='boolean')accents=stored.accents;
 }
}catch{}
function remember(){
 try{localStorage.setItem(KEY,JSON.stringify({theme,strength,accents}));}catch{}
}
function calcFilter(){
 if(theme==='classic')return 'none';
 const t=strength/100;
 if(theme==='pop')return 'saturate('+(1+.78*t).toFixed(2)+') contrast('+(1+.09*t).toFixed(2)+') brightness('+(1+.025*t).toFixed(3)+')';
 if(theme==='golden')return 'sepia('+(0.13+.17*t).toFixed(2)+') saturate('+(1+.36*t).toFixed(2)+') hue-rotate(-7deg) brightness(1.035)';
 return 'saturate('+(0.85+.21*t).toFixed(2)+') brightness('+(1.05+.03*t).toFixed(2)+') contrast(.97)';
}
function update(){
 filter=calcFilter();
 document.documentElement.style.setProperty('--bako-color-filter',filter);
 document.body.dataset.artPalette=theme;
 value.textContent=strength+'%';
 slider.value=String(strength);
 accentSwitch.checked=accents;
 for(const btn of buttons){
  const active=btn.dataset.colorTheme===theme;
  btn.setAttribute('aria-pressed',String(active));
 }
 remember();schedule();
}
function hashId(value){
 const s=String(value);let h=2166136261;
 for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
 return h>>>0;
}
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,1.5);
 accent.width=Math.round(w*dpr);accent.height=Math.round(h*dpr);
 accent.style.width=w+'px';accent.style.height=h+'px';
 ctx.setTransform(dpr,0,0,dpr,0,0);schedule();
}
function schedule(){
 if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;draw();});
}
function draw(){
 ctx.clearRect(0,0,w,h);drawnLast=0;rendered++;
 if(!accents||theme==='classic'||strength===0)return;
 const state=window.smallBakoTrafficState?.();
 if(!state?.ready||state.zoom<.85)return;
 const colors=PALETTES[theme].roofs;
 const zoom=state.zoom;
 let drawn=0;
 ctx.save();ctx.globalAlpha=.19+.21*strength/100;
 for(const b of state.buildings||[]){
  // Do not repaint an actual OSM-tagged roof color, recognizable landmark,
  // gable, or non-roof structure. Only untagged simplified flat rooftops.
  if(b.roofColourTagged||b.roofTagged||b.roofRise>0||b.kind==='landmark'||
     b.kind==='hotel'||b.kind==='canopy'||b.kind==='parking'||b.area<28||
     !Array.isArray(b.points)||b.points.length<3)continue;
  const center=state.project(b.cx,b.cz,b.h);
  const radius=Math.min(150,Math.sqrt(b.area)*zoom);
  if(center.x< -radius-35||center.x>w+radius+35||
     center.y< -radius-35||center.y>h+radius+35)continue;
  const path=new Path2D();
  b.points.forEach((p,i)=>{
   const q=state.project(p.x,p.z,b.h);
   if(!i)path.moveTo(q.x,q.y);else path.lineTo(q.x,q.y);
  });
  path.closePath();ctx.fillStyle=colors[hashId(b.id)%colors.length];
  ctx.fill(path);drawn++;
  if(drawn>=820)break;
 }
 ctx.restore();drawnLast=drawn;
}
function close(){
 open=false;studio.hidden=true;
 toggle.setAttribute('aria-expanded','false');
}
function show(){
 // The two optional header editors do not compete for vertical space.
 if(!document.getElementById('zoningFilters')?.hidden)zoningDone?.click();
 open=true;studio.hidden=false;toggle.setAttribute('aria-expanded','true');
 if(innerWidth<=800&&weather&&!weather.classList.contains('collapsed'))weatherCollapse?.click();
}
toggle.addEventListener('click',()=>{if(open)close();else show();});
done?.addEventListener('click',close);
document.getElementById('zoningToggle')?.addEventListener('click',close);
document.getElementById('zoningFilterShow')?.addEventListener('click',close);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&open&&!(document.activeElement?.matches?.('#mapSearch'))){close();toggle.focus();}
});
if(weather)new MutationObserver(()=>{
 if(open&&innerWidth<=800&&!weather.classList.contains('collapsed'))close();
}).observe(weather,{attributes:true,attributeFilter:['class']});
slider.addEventListener('input',v=>{
 strength=clamp(Number(slider.value)||0,0,100);update();
});
accentSwitch.addEventListener('change',()=>{accents=accentSwitch.checked;update();});
for(const btn of buttons)btn.addEventListener('click',()=>{
 theme=btn.dataset.colorTheme;update();
});
window.addEventListener('resize',resize);
window.addEventListener('small-bako-view-changed',schedule);
window.addEventListener('small-bako-roads-ready',()=>{ready=true;schedule();});
window.SmallBakoColorStudio={
 exportIllustration(baseCanvas){
  const out=document.createElement('canvas');out.width=baseCanvas.width;out.height=baseCanvas.height;
  const g=out.getContext('2d');if(!g)return baseCanvas.toDataURL('image/png');
  // Include the actual selected artwork filter, which CSS alone would omit
  // from the saved PNG; keep source-accurate thematic data out, as before.
  g.filter=filter;g.drawImage(baseCanvas,0,0);g.filter='none';
  if(accents&&theme!=='classic'&&strength>0)g.drawImage(accent,0,0,out.width,out.height);
  return out.toDataURL('image/png');
 }
};
// The existing main renderer saves only its raw Canvas. Intercept the
// download button before its normal handler so the selected CSS palette and
// painted roof accents are present in the PNG too, without rewriting any
// GIS or baked-tile rendering code.
document.getElementById('export')?.addEventListener('click',event=>{
 event.preventDefault();event.stopImmediatePropagation();
 const link=document.createElement('a');
 link.download='small-bako-illustration.png';
 link.href=window.SmallBakoColorStudio.exportIllustration(base);
 link.click();
},true);
window.smallBakoColorState=()=>({
 theme,strength,accents,open,filter,defaultTheme:'pop',visibleRoofAccents:drawnLast,
 mapFilter:document.documentElement.style.getPropertyValue('--bako-color-filter'),
 zoningUnchanged:true,getRoutesUnchanged:true,artworkNotSurvey:true
});
resize();update();
})();
