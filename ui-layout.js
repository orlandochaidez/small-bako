/* Keep all Small Bako panels separated with a compact hamburger dock.
 * Panels may be fully hidden, without reserving their old large screen area.
 * The dock button (not the normally hidden drawer) defines the footer reserve.
 */
(()=>{
'use strict';
const root=document.documentElement;
const header=document.querySelector('header');
const headerShow=document.getElementById('showHeader');
const menuToggle=document.getElementById('menuToggle');
const menu=document.getElementById('mapMenu');
const live=document.getElementById('bakoLive');
const liveShow=document.getElementById('showWeather');
const info=document.getElementById('info');
const businesses=document.getElementById('businessPanel');
const liveCollapse=document.getElementById('liveCollapse');
const businessClose=document.getElementById('businessClose');
if(!header||!menuToggle||!live||!info||!businesses)return;
let scheduled=false;
let beforeInfo=!info.hidden,beforeBusiness=!businesses.hidden;
let beforeCollapsed=live.classList.contains('collapsed');
function small(){return innerWidth<=800;}
function setVar(name,value){
 const v=Math.round(value)+'px';
 if(root.style.getPropertyValue(name)!==v)root.style.setProperty(name,v);
}
function measure(){
 scheduled=false;
 // The left restore chip occupies much less room than the full header.
 const headerBottom=header.hidden
  ?Math.ceil((headerShow?.getBoundingClientRect().bottom||46)+12)
  :Math.ceil(header.getBoundingClientRect().bottom+10);
 // Menu drawer is hidden until requested. The fixed button always determines
 // the safe area below weather, info and business cards.
 const footer=Math.ceil(innerHeight-menuToggle.getBoundingClientRect().top)+10;
 setVar('--header-bottom',headerBottom);
 setVar('--nav-reserve',footer);
 const weatherTop=live.hidden
  ?innerHeight-footer-14
  :live.getBoundingClientRect().top;
 setVar('--panel-space',Math.max(105,weatherTop-headerBottom-12));
}
function schedule(){
 if(scheduled)return;
 scheduled=true;requestAnimationFrame(measure);
}
function reconcile(){
 const currentInfo=!info.hidden;
 const currentBusiness=!businesses.hidden;
 const collapsed=live.classList.contains('collapsed');
 if(small()){
  const newInfo=currentInfo&&!beforeInfo;
  const newBusiness=currentBusiness&&!beforeBusiness;
  const reopenedWeather=!live.hidden&&!collapsed&&beforeCollapsed;
  if(reopenedWeather&&(currentInfo||currentBusiness)){
   if(currentInfo)info.hidden=true;
   if(currentBusiness)businessClose?.click();
  }else{
   if(newInfo&&currentBusiness)businessClose?.click();
   else if(newBusiness&&currentInfo)info.hidden=true;
   if(!live.hidden&&(newInfo||newBusiness)&&!live.classList.contains('collapsed'))liveCollapse?.click();
  }
 }
 beforeInfo=!info.hidden;
 beforeBusiness=!businesses.hidden;
 beforeCollapsed=live.classList.contains('collapsed');
 schedule();
}
const resizes=new ResizeObserver(schedule);
for(const item of [header,headerShow,menuToggle,menu,live,liveShow,info,businesses].filter(Boolean))
 resizes.observe(item);
const observer=new MutationObserver(reconcile);
observer.observe(info,{attributes:true,attributeFilter:['hidden']});
observer.observe(businesses,{attributes:true,attributeFilter:['hidden']});
observer.observe(live,{attributes:true,attributeFilter:['class','hidden']});
observer.observe(header,{attributes:true,attributeFilter:['hidden']});
observer.observe(menuToggle,{attributes:true,attributeFilter:['aria-expanded']});
window.addEventListener('resize',()=>{reconcile();schedule();});
window.addEventListener('orientationchange',schedule);
window.addEventListener('small-bako-ui-layout-changed',schedule);
document.fonts?.ready.then(schedule);
window.smallBakoLayoutState=()=>({
 headerBottom:header.hidden?(headerShow?.getBoundingClientRect().bottom||0):header.getBoundingClientRect().bottom,
 navTop:menuToggle.getBoundingClientRect().top,
 menuOpen:!!menu&&!menu.hidden,
 weatherVisible:!live.hidden,
 headerVisible:!header.hidden,
 weatherTop:live.hidden?null:live.getBoundingClientRect().top,
 weatherBottom:live.hidden?null:live.getBoundingClientRect().bottom,
 infoVisible:!info.hidden,businessVisible:!businesses.hidden,
 weatherCollapsed:live.classList.contains('collapsed'),
 compact:small(),compassDocked:header.contains(document.getElementById('compassWidget'))
});
schedule();
})();
