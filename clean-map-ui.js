/* Small Bako clean-map UI.
 * One keyboard-friendly organized menu, two independent hideable info panels.
 * UI preferences are local to this browser. All map controls retain their IDs.
 */
(()=>{
'use strict';
const root=document.documentElement;
const header=document.querySelector('header');
const weather=document.getElementById('bakoLive');
const info=document.getElementById('info');
const business=document.getElementById('businessPanel');
const toggle=document.getElementById('menuToggle');
const menu=document.getElementById('mapMenu');
const backdrop=document.getElementById('menuBackdrop');
const menuClose=document.getElementById('menuClose');
const headerHide=document.getElementById('headerHide');
const headerShow=document.getElementById('showHeader');
const weatherHide=document.getElementById('weatherHide');
const weatherShow=document.getElementById('showWeather');
const clean=document.getElementById('cleanMap');
const restore=document.getElementById('restorePanels');
if(!header||!weather||!toggle||!menu||!backdrop||!headerShow||!weatherShow)return;

const HEADER_KEY='small-bako-hide-header-v1';
const WEATHER_KEY='small-bako-hide-weather-v1';
let menuOpen=false;
const store=(key,value)=>{
 try{localStorage.setItem(key,value?'1':'0');}catch(_){}
};
const read=(key)=>{
 try{return localStorage.getItem(key)==='1';}catch(_){return false;}
};
const notify=()=>{
 document.body.classList.toggle('small-bako-clean-view',header.hidden&&weather.hidden);
 window.dispatchEvent(new Event('small-bako-ui-layout-changed'));
};
const setInfoVisible=(on,persist=true)=>{
 header.hidden=!on;headerShow.hidden=!!on;
 headerShow.setAttribute('aria-expanded',String(!!on));
 if(persist)store(HEADER_KEY,!on);
 notify();
};
const setWeatherVisible=(on,persist=true)=>{
 weather.hidden=!on;weatherShow.hidden=!!on;
 weatherShow.setAttribute('aria-expanded',String(!!on));
 if(persist)store(WEATHER_KEY,!on);
 notify();
};
const setMenuOpen=(on)=>{
 menuOpen=!!on;
 menu.hidden=!on;
 backdrop.hidden=!on;
 toggle.setAttribute('aria-expanded',String(on));
 toggle.setAttribute('aria-label',on?'Close map menu':'Open map menu');
 toggle.querySelector('.menuToggleLabel').textContent=on?'Close':'Menu';
 document.body.classList.toggle('map-menu-open',on);
 notify();
 if(on){
  menuClose.focus({preventScroll:true});
 }else if(menu.contains(document.activeElement)||document.activeElement===menuClose){
  toggle.focus({preventScroll:true});
 }
};
const cleanMap=()=>{
 setInfoVisible(false);setWeatherVisible(false);
 if(info)info.hidden=true;
 if(business&&!business.hidden)document.getElementById('businessClose')?.click();
 // All data overlays and vehicle settings remain as the visitor selected.
 setMenuOpen(false);
};
const showPanels=()=>{
 setInfoVisible(true);setWeatherVisible(true);
 if(weather.classList.contains('collapsed'))document.getElementById('liveCollapse')?.click();
 setMenuOpen(false);
};
toggle.addEventListener('click',()=>setMenuOpen(!menuOpen));
menuClose?.addEventListener('click',()=>setMenuOpen(false));
backdrop.addEventListener('click',()=>setMenuOpen(false));
headerHide?.addEventListener('click',()=>{
 setInfoVisible(false);headerShow.focus({preventScroll:true});
});
headerShow.addEventListener('click',()=>{
 setInfoVisible(true);headerHide?.focus({preventScroll:true});
});
weatherHide?.addEventListener('click',()=>{
 setWeatherVisible(false);weatherShow.focus({preventScroll:true});
});
weatherShow.addEventListener('click',()=>{
 setWeatherVisible(true);weatherHide?.focus({preventScroll:true});
});
clean?.addEventListener('click',cleanMap);
restore?.addEventListener('click',showPanels);
// Keep the menu unobtrusive after selecting a feature. Open the left header
// automatically when it is required to display the selected feature settings.
const opensInfo=new Set([
 'colorsToggle','zoningToggle','propertyExplorerToggle','watchlistToggle'
]);
menu.addEventListener('click',e=>{
 const button=e.target?.closest?.('button,a');
 if(!button||button===menuClose||button===clean||button===restore)return;
 if(opensInfo.has(button.id))setInfoVisible(true);
 // The business list is a separate right-side panel.
 setMenuOpen(false);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&menuOpen){e.preventDefault();setMenuOpen(false);}
});
window.SmallBakoUI={
 showInfo:()=>setInfoVisible(true),hideInfo:()=>setInfoVisible(false),
 showWeather:()=>setWeatherVisible(true),hideWeather:()=>setWeatherVisible(false),
 cleanMap,restorePanels:showPanels,openMenu:()=>setMenuOpen(true),
 closeMenu:()=>setMenuOpen(false),
};
window.smallBakoUIState=()=>({
 menuOpen,headerVisible:!header.hidden,weatherVisible:!weather.hidden,
 infoCardVisible:!!info&&!info.hidden,businessVisible:!!business&&!business.hidden,
 headerShortcutVisible:!headerShow.hidden,weatherShortcutVisible:!weatherShow.hidden
});
setInfoVisible(!read(HEADER_KEY),false);
setWeatherVisible(!read(WEATHER_KEY),false);
setMenuOpen(false);
})();
