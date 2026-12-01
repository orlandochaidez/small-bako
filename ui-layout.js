/* Small Bako overlay layout manager.
 * Uses actual header / toolbar / weather sizes instead of hard-coded top
 * positions. Panels do not fight the compass, toolbar or each other on phones.
 * No map geometry or data-fetch behavior is changed.
 */
(()=>{
'use strict';
const root=document.documentElement;
const header=document.querySelector('header');
const nav=document.querySelector('nav');
const live=document.getElementById('bakoLive');
const info=document.getElementById('info');
const businesses=document.getElementById('businessPanel');
const liveCollapse=document.getElementById('liveCollapse');
const businessClose=document.getElementById('businessClose');
if(!header||!nav||!live||!info||!businesses)return;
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
 const headerBottom=Math.ceil(header.getBoundingClientRect().bottom)+10;
 const footer=Math.ceil(innerHeight-nav.getBoundingClientRect().top)+8;
 setVar('--header-bottom',headerBottom);
 setVar('--nav-reserve',footer);
 // The right-side weather panel is always below the header and above the
 // swipeable map toolbar. Keep the property / business cards ABOVE weather.
 const weatherTop=live.getBoundingClientRect().top;
 setVar('--panel-space',Math.max(36,weatherTop-headerBottom-12));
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
  // Opening a map card closes competing cards and reduces the weather stack.
  // Visitors can reopen weather: doing so closes the active map card instead
  // of allowing weather to obscure its content.
  const newInfo=currentInfo&&!beforeInfo;
  const newBusiness=currentBusiness&&!beforeBusiness;
  const reopenedWeather=!collapsed&&beforeCollapsed;
  if(reopenedWeather&&(currentInfo||currentBusiness)){
   if(currentInfo)info.hidden=true;
   if(currentBusiness)businessClose?.click();
  }else{
   if(newInfo&&currentBusiness)businessClose?.click();
   else if(newBusiness&&currentInfo)info.hidden=true;
   if((newInfo||newBusiness)&&!live.classList.contains('collapsed'))liveCollapse?.click();
  }
 }
 beforeInfo=!info.hidden;
 beforeBusiness=!businesses.hidden;
 beforeCollapsed=live.classList.contains('collapsed');
 schedule();
}
const resizes=new ResizeObserver(schedule);
for(const item of [header,nav,live,info,businesses])resizes.observe(item);
new MutationObserver(reconcile).observe(info,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(reconcile).observe(businesses,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(reconcile).observe(live,{attributes:true,attributeFilter:['class']});
window.addEventListener('resize',()=>{reconcile();schedule();});
window.addEventListener('orientationchange',schedule);
document.fonts?.ready.then(schedule);
window.smallBakoLayoutState=()=>({
 headerBottom:header.getBoundingClientRect().bottom,
 navTop:nav.getBoundingClientRect().top,
 weatherTop:live.getBoundingClientRect().top,
 weatherBottom:live.getBoundingClientRect().bottom,
 infoVisible:!info.hidden,businessVisible:!businesses.hidden,
 weatherCollapsed:live.classList.contains('collapsed'),
 compact:small(),compassDocked:header.contains(document.getElementById('compassWidget'))
});
schedule();
})();
