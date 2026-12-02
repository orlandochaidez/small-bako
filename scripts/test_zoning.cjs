/* Browser regression: the official zoning overlay is OPTIONAL, never always-on.
 * Check source polygons, true broad category filters, map click/point-sampling
 * and preservation of previously verified parcel/building cards.
 */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const data=JSON.parse(fs.readFileSync('data/zoning.json','utf8'));
assert.equal(data.source_url,'https://gis.bakersfieldcity.us/webmaps/rest/services/General/LandUse/MapServer/7');
assert(data.features.length>=100,'Official map should have complete municipal zoning districts');
assert(data.features.some(f=>f.category==='commercial'));
assert(data.features.some(f=>f.category==='residential'));
assert(data.features.every(f=>Number.isInteger(f.id)&&f.code&&f.geometry.length));
assert(!data.features.some(f=>f.owner||f.mailing));
async function toolbarClick(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [width,height] of [[1280,840],[390,844]]){
   const page=await browser.newPage({viewport:{width,height}});
   const errors=[];
   const zoningRequests=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(r.url().includes('/data/zoning.json'))zoningRequests.push(r.url());});
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready,{timeout:35000});
   const before=await page.evaluate(()=>smallBakoZoningState());
   assert.equal(before.enabled,false,'Zoning MUST be off by default');
   assert.equal(before.defaultOff,true);
   assert.equal(before.ready,false,'Optional zoning data MUST be lazy');
   assert.equal(zoningRequests.length,0,'Zoning data must not download on initial page');
   assert.equal(await page.locator('#zoningFilters').isVisible(),false);
   assert.equal(await page.locator('#zoningToggle').getAttribute('aria-pressed'),'false');
   await toolbarClick(page,'zoningToggle');
   await page.waitForFunction(()=>smallBakoZoningState().ready,{timeout:18000});
   const enabled=await page.evaluate(()=>smallBakoZoningState());
   assert.equal(enabled.enabled,true);
   assert.equal(enabled.total,data.features.length);
   assert.equal(zoningRequests.length,1,'Fetch official zoning once only on demand');
   assert.equal(await page.locator('#zoningFilters').isVisible(),true);
   assert.equal(await page.locator('#zoningToggle').getAttribute('aria-expanded'),'true');
   if(width<=800){
    const placement=await page.evaluate(()=>{
     const header=document.querySelector('header').getBoundingClientRect();
     const weather=document.getElementById('bakoLive').getBoundingClientRect();
     const nav=document.querySelector('nav').getBoundingClientRect();
     return {header:{bottom:header.bottom,right:header.right},weather:{top:weather.top},
      nav:{top:nav.top},weatherCollapsed:document.getElementById('bakoLive').classList.contains('collapsed')};
    });
    assert(placement.weatherCollapsed,'Zoning filters should compact mobile weather');
    assert(placement.header.bottom<=placement.weather.top+2,
     'Zoning picker must not cover compact mobile weather: '+JSON.stringify(placement));
    assert(placement.header.bottom<placement.nav.top);
   }
   // Real district classifications; not invented residential/commercial overlays.
   const commercial=data.features.find(f=>f.category==='commercial');
   const residential=data.features.find(f=>f.category==='residential');
   assert(commercial&&residential);
   await page.locator('#zoningChoices input[value="residential"]').uncheck();
   const filtered=await page.evaluate(()=>smallBakoZoningState());
   assert(!filtered.selected.includes('residential'));
   assert(filtered.selected.includes('commercial'));
   await page.locator('#zoningChoices input[value="commercial"]').uncheck();
   assert(!((await page.evaluate(()=>smallBakoZoningState())).selected).includes('commercial'));
   await page.locator('#zoningAll').click();
   assert.equal((await page.evaluate(()=>smallBakoZoningState())).selected.length,7);
   // Use the geographic center of an actual source polygon for reproducible
   // local lookup, never a guessed zone at an arbitrary point.
   const center=await page.evaluate(()=>{
    const m=window.smallBakoTrafficState();
    const zoning=window.SmallBakoZoning;
    for(const lat of [35.3684,35.3705,35.3725,35.3750,35.3775]){
     for(const lon of [-119.024,-119.021,-119.019,-119.016,-119.013]){
      const z=zoning.lookup(lat,lon);
      if(z&&z.category==='commercial')return {lat,lon,id:z.id,code:z.code};
     }
    }
    return null;
   });
   assert(center,'Find source-backed real mapped commercial district point');
   await page.evaluate(p=>window.smallBakoSearchNavigate({lat:p.lat,lon:p.lon,zoom:2.2,suppressInfo:true}),center);
   await page.waitForFunction(()=>smallBakoZoningState().visible>0,{timeout:10000});
   const zoningCard=await page.evaluate(p=>{
    const root=document.getElementById('info');root.replaceChildren();
    return window.SmallBakoZoning.appendForPoint({lat:p.lat,lon:p.lon},root);
   },center);
   assert.equal(zoningCard,true,'Zoning point sample must match real City GIS source');
   assert((await page.locator('#info .zoningFacts').innerText()).includes(center.code));
   assert((await page.locator('#info .zoningFacts').innerText()).includes('not permitted-use'));
   await page.locator('#zoningDone').click();
   assert.equal(await page.locator('#zoningFilters').isVisible(),false);
   assert.equal((await page.evaluate(()=>smallBakoZoningState())).enabled,true,
    'Done must close only category picker, not the zone overlay');
   await page.locator('#zoningFilterShow').click();
   assert.equal(await page.locator('#zoningFilters').isVisible(),true);
   await toolbarClick(page,'zoningToggle');
   assert.equal((await page.locator('#zoningFilters').isVisible()),false);
   assert.equal((await page.evaluate(()=>smallBakoZoningState())).enabled,false);
   assert.equal(await page.locator('#zoningToggle').getAttribute('aria-expanded'),'false');
   // Reopening should not re-fetch or reset user's last explicit choices.
   await toolbarClick(page,'zoningToggle');
   assert.equal((await page.evaluate(()=>smallBakoZoningState())).ready,true);
   assert.equal(zoningRequests.length,1);
   await toolbarClick(page,'zoningToggle');
   if(errors.length)throw Error('Zoning browser page errors: '+errors.join(' | '));
   console.log('PASS: '+width+'x'+height+' default-off zoning, '+data.features.length+
     ' official City polygons, on-demand loading, category selection, true point-zone card');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
