/* Responsive clean-map / grouped hamburger regression.
 * Verify no paid APIs, no base-map changes and all controls still clickable.
 */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
function within(rect,w,h,pad=3){
 return rect.x>=-pad&&rect.y>=-pad&&rect.right<=w+pad&&rect.bottom<=h+pad;
}
async function clickFeature(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [width,height] of [[1440,900],[768,700],[390,844],[320,568]]){
   const context=await browser.newContext({viewport:{width,height}});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready&&window.smallBakoUIState,{timeout:45000});
   const initial=await page.evaluate(()=>({ui:smallBakoUIState(),layout:smallBakoLayoutState(),zoom:smallBakoTrafficState().zoom}));
   assert.equal(initial.ui.menuOpen,false);
   assert.equal(initial.ui.headerVisible,true);
   assert.equal(initial.ui.weatherVisible,true);
   assert.equal(await page.locator('#mapMenu').isVisible(),false);
   assert.equal(await page.locator('#showHeader').isVisible(),false);
   assert.equal(await page.locator('#showWeather').isVisible(),false);
   assert.equal(initial.layout.menuOpen,false);
   const ids=['wholeArea','streetCheck','colorsToggle','zoningToggle','propertyExplorerToggle',
    'watchlistToggle','getRoutesToggle','streetDetailToggle','zoomIn','zoomOut','trafficToggle',
    'busToggle','trainToggle','aircraftToggle','businessToggle','placeNamesToggle','labelToggle','export'];
   for(const id of ids)assert.equal(await page.locator('#'+id).count(),1,'Preserved button '+id);
   assert.equal(await page.locator('a[href="./three.html"]').count(),0,
    'Retired Three.js mini-map must not appear in hamburger menu');
   assert.equal(await page.locator('nav#mapMenu a.control').count(),0,
    'Menu must not have dangling links to retired 3D viewers');
   await page.locator('#menuToggle').click();
   assert.equal(await page.locator('#menuToggle').getAttribute('aria-expanded'),'true');
   assert.equal(await page.locator('#mapMenu').isVisible(),true);
   assert.equal(await page.locator('.menuGroup').count(),4);
   const menu=await page.locator('#mapMenu').boundingBox();
   assert(menu&&within({x:menu.x,y:menu.y,right:menu.x+menu.width,bottom:menu.y+menu.height},width,height),
    'Menu must fit screen without horizontal overflow: '+JSON.stringify(menu));
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#mapMenu').isVisible(),false);
   // X for each upper panel, and unobtrusive independent restore chips.
   await page.locator('#headerHide').click();
   assert.equal((await page.evaluate(()=>smallBakoUIState())).headerVisible,false);
   assert.equal(await page.locator('#showHeader').isVisible(),true);
   await page.locator('#weatherHide').click();
   assert.equal((await page.evaluate(()=>smallBakoUIState())).weatherVisible,false);
   assert.equal(await page.locator('#showWeather').isVisible(),true);
   const cleared=await page.evaluate(()=>smallBakoLayoutState());
   assert(cleared.headerBottom<100,'Hidden header should not reserve full panel height');
   assert(cleared.navTop>height-90,'Menu launcher should define bottom reserved space');
   assert.equal((await page.evaluate(()=>smallBakoTrafficState().zoom)),initial.zoom);
   await page.locator('#showHeader').click();
   await page.locator('#showWeather').click();
   assert.equal((await page.evaluate(()=>smallBakoUIState())).headerVisible,true);
   assert.equal((await page.evaluate(()=>smallBakoUIState())).weatherVisible,true);
   // Existing real zoning overlay works from its new menu location.
   await clickFeature(page,'zoningToggle');
   await page.waitForFunction(()=>smallBakoZoningState?.().ready,{timeout:16000});
   assert.equal((await page.evaluate(()=>smallBakoZoningState())).enabled,true);
   assert.equal(await page.locator('#mapMenu').isVisible(),false);
   assert.equal(await page.locator('#zoningFilters').isVisible(),true);
   await clickFeature(page,'zoningToggle');
   assert.equal((await page.evaluate(()=>smallBakoZoningState())).enabled,false);
   // Clean map action does not change real overlay state or illustrated camera.
   await page.locator('#menuToggle').click();
   await page.locator('#cleanMap').click();
   assert.equal((await page.evaluate(()=>smallBakoUIState())).headerVisible,false);
   assert.equal((await page.evaluate(()=>smallBakoUIState())).weatherVisible,false);
   assert.equal(await page.locator('#mapMenu').isVisible(),false);
   assert.equal((await page.evaluate(()=>smallBakoTrafficState().zoom)),initial.zoom);
   // Local preference survives a reload in this same browser.
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>smallBakoUIState&&smallBakoLayoutState,{timeout:15000});
   assert.equal((await page.evaluate(()=>smallBakoUIState())).headerVisible,false);
   assert.equal((await page.evaluate(()=>smallBakoUIState())).weatherVisible,false);
   await page.locator('#menuToggle').click();
   await page.locator('#restorePanels').click();
   assert.equal((await page.evaluate(()=>smallBakoUIState())).headerVisible,true);
   assert.equal((await page.evaluate(()=>smallBakoUIState())).weatherVisible,true);
   assert.equal((await page.evaluate(()=>smallBakoUIState())).menuOpen,false);
   if(errors.length)throw Error(width+'x'+height+' JavaScript errors: '+errors.join(' | '));
   console.log('PASS: '+width+'x'+height+' categorized menu, panel X/restore, clean full map, zoning and local preferences');
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
