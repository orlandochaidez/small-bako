/* Small Bako compass: true geographic north projected onto the fixed isometric
 * street map. This is NOT a live phone/device heading or a map rotation control.
 */
(()=>{
'use strict';
const rose=document.getElementById('compassRose');
const tip=document.getElementById('compassTip');
const needle=document.getElementById('compassNeedle');
const widget=document.getElementById('compassWidget');
if(!rose||!tip||!needle||!widget)return;
const marks=[...rose.querySelectorAll('[data-cardinal]')];
let northDegrees=60,expanded=false,projectionReady=false;
function draw(){
 needle.style.transform='rotate('+northDegrees.toFixed(3)+'deg)';
 for(const mark of marks){
  const offset={N:0,E:90,S:180,W:270}[mark.dataset.cardinal];
  if(offset===undefined)continue;
  const radians=(northDegrees+offset)*Math.PI/180;
  mark.setAttribute('x',(50+35*Math.sin(radians)).toFixed(2));
  mark.setAttribute('y',(50-35*Math.cos(radians)+4).toFixed(2));
 }
 rose.title='True north on this fixed isometric map · '+Math.round(northDegrees)+'° clockwise from screen up';
}
function orient(){
 const state=window.smallBakoTrafficState?.();
 if(!state?.ready)return;
 // Map coordinates: positive x is east, positive z is south.
 // Compute the north arrow from the SAME projection as OSM roads and buildings.
 const origin=state.project(0,0,0);
 const north=state.project(0,-100,0);
 const dx=north.x-origin.x,dy=north.y-origin.y;
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<.0001)return;
 northDegrees=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
 projectionReady=true;
 draw();
}
function setExpanded(value){
 expanded=Boolean(value);
 rose.setAttribute('aria-expanded',String(expanded));
 tip.hidden=!expanded;
}
rose.addEventListener('click',()=>setExpanded(!expanded));
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&expanded){setExpanded(false);rose.focus();}});
document.addEventListener('pointerdown',event=>{if(expanded&&!widget.contains(event.target))setExpanded(false);});
window.addEventListener('small-bako-roads-ready',orient);
window.smallBakoCompassState=()=>({northDegrees,projectionReady,expanded,geographicNorth:true,deviceHeading:false,mapRotates:false});
draw();orient();
})();
