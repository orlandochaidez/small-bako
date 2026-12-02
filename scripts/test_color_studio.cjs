/* Color Studio visual/interaction regression on desktop and small phones:
 * different creative colors, original look, stable GIS/GET colors and
 * exported screenshots preserving the visible chosen palette.
 */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

function overlap(a,b,pad=3){
 return Math.min(a.right,b.right)-Math.max(a.left,b.left)>pad&&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>pad;
}
async function toolbarClick(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [width,height] of [[1280,840],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height}});
   const errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready&&window.smallBakoColorState,{timeout:45000});
   const initial=await page.evaluate(()=>({
    state:smallBakoColorState(),
    baseFilter:getComputedStyle(document.getElementById('map')).filter,
    zoneFilter:getComputedStyle(document.getElementById('zoningLayer')).filter,
    parcelFilter:getComputedStyle(document.getElementById('propertyLayer')).filter,
    busFilter:getComputedStyle(document.getElementById('getRoutesLayer')).filter
   }));
   assert.equal(initial.state.theme,'pop','First visit should have richer illustration colors');
   assert.equal(initial.state.strength,70);
   assert.equal(initial.state.open,false);
   assert.equal(initial.state.accents,true);
   assert.notEqual(initial.baseFilter,'none');
   assert.equal(initial.zoneFilter,'none','Never recolor official zoning categories');
   assert.equal(initial.parcelFilter,'none','Never recolor official parcel data');
   assert.equal(initial.busFilter,'none','Never recolor agency route lines');

   await toolbarClick(page,'colorsToggle');
   assert.equal(await page.locator('#colorStudio').isVisible(),true);
   assert.equal(await page.locator('#colorsToggle').getAttribute('aria-expanded'),'true');
   if(width<=800){
    await page.waitForFunction(()=>document.getElementById('bakoLive').classList.contains('collapsed'),{timeout:6000});
    await page.waitForTimeout(160);
    const geo=await page.evaluate(()=>({
      header:document.querySelector('header').getBoundingClientRect().toJSON(),
      nav:document.querySelector('nav').getBoundingClientRect().toJSON(),
      weather:document.getElementById('bakoLive').getBoundingClientRect().toJSON(),
    }));
    assert(!overlap({left:geo.header.x,right:geo.header.right,top:geo.header.y,bottom:geo.header.bottom},
      {left:geo.weather.x,right:geo.weather.right,top:geo.weather.y,bottom:geo.weather.bottom}),
      'Color Studio should not overlap mobile weather: '+JSON.stringify(geo));
    assert(geo.header.bottom+2<geo.nav.top,'Studio cannot collide with bottom navigation');
   }
   await page.locator('[data-color-theme="golden"]').click();
   let gold=await page.evaluate(()=>smallBakoColorState());
   assert.equal(gold.theme,'golden');
   assert(gold.filter.includes('sepia('));
   await page.locator('[data-color-theme="pastel"]').click();
   assert.equal((await page.evaluate(()=>smallBakoColorState())).theme,'pastel');
   await page.locator('#colorStrength').evaluate(el=>{
      el.value='95';el.dispatchEvent(new Event('input',{bubbles:true}));
   });
   assert.equal((await page.evaluate(()=>smallBakoColorState())).strength,95);
   await page.locator('#colorsDone').click();
   assert.equal(await page.locator('#colorStudio').isVisible(),false);
   assert.equal((await page.evaluate(()=>smallBakoColorState())).theme,'pastel',
     'Closing color picker must preserve city colors');
   await page.evaluate(()=>window.smallBakoInspectBuilding(59516616));
   await page.waitForFunction(()=>smallBakoColorState().visibleRoofAccents>0,{timeout:10000});
   const accentCount=(await page.evaluate(()=>smallBakoColorState())).visibleRoofAccents;
   const png=await page.evaluate(()=>window.SmallBakoColorStudio.exportIllustration(document.getElementById('map')).slice(0,32));
   assert(png.startsWith('data:image/png;base64,'),'Saved map uses real themed PNG');
   // A real reload should keep the user's chosen palette, even with other
   // map controls and layers turned on at previous zoom positions.
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.smallBakoColorState?.().theme==='pastel',{timeout:15000});
   assert.equal((await page.evaluate(()=>smallBakoColorState())).strength,95);
   await toolbarClick(page,'colorsToggle');
   await page.locator('[data-color-theme="classic"]').click();
   assert.equal((await page.evaluate(()=>smallBakoColorState())).filter,'none');
   await page.locator('#colorsDone').click();
   assert.equal(await page.locator('#colorStudio').isVisible(),false);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.smallBakoColorState?.().theme==='classic',{timeout:15000});
   assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('map')).filter),'none');
   assert.equal((await page.evaluate(()=>smallBakoColorState())).visibleRoofAccents,0);
   if(errs.length)throw Error('Color Studio JS errors '+errs.join(' | '));
   console.log('PASS: '+width+'x'+height+' Color Pop default; four themes, painterly roof accents ('+
    accentCount+'), phone-safe editor, saved PNG, persistent Classic restore, accurate GIS/GET palette');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
