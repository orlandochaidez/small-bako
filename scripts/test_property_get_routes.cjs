/* End-to-end property explorer and real published GET route line assertions. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const parcels=JSON.parse(fs.readFileSync('data/property-outlines.json','utf8'));
const routes=JSON.parse(fs.readFileSync('data/get-route-shapes.json','utf8'));
assert(parcels.parcels.length>=350);
assert(routes.routes.length>=2);
assert(parcels.parcels.every(p=>/^\d{8}$/.test(p.apn)&&p.geometry.length>=4));
assert(routes.routes.every(r=>r.segments.length&&/^#[\da-fA-F]{6}$/.test(r.color)));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [w,h] of [[1280,840],[390,844]]){
   const page=await browser.newPage({viewport:{width:w,height:h}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready,{timeout:35000});
   await page.locator('#propertyExplorerToggle').click();
   await page.waitForFunction(()=>window.smallBakoPropertyState?.().ready,{timeout:15000});
   const initial=await page.evaluate(()=>window.smallBakoPropertyState());
   assert.equal(initial.ownerData,false);
   assert.equal(initial.parcelCount,parcels.parcels.length);
   assert.equal(initial.enabled,true);
   // The City GIS Fox Theater land parcel is known to have a building match.
   const apn=parcels.parcels.find(p=>p.apn==='00323202')?.apn||parcels.parcels[0].apn;
   assert.equal(await page.evaluate(apn=>window.SmallBakoPropertyExplorer.showApn(apn),apn),true);
   assert((await page.locator('#info').innerText()).includes(apn));
   assert((await page.locator('#info').innerText()).includes('Owner names are NOT available'));
   const card=await page.locator('#info').innerText();
   assert(card.includes('Kern County property search'));
   // Switch off: mapped highlights must disappear without affecting map.
   await page.locator('#propertyExplorerToggle').click();
   assert.equal((await page.evaluate(()=>window.smallBakoPropertyState())).enabled,false);
   // GET route selector is based on agency GTFS shape records, not vehicles.
   await page.locator('#getRoutesToggle').click();
   await page.waitForFunction(()=>window.smallBakoGetRoutesState?.().ready,{timeout:15000});
   const getState=await page.evaluate(()=>window.smallBakoGetRoutesState());
   assert.equal(getState.totalRoutes,routes.routes.length);
   assert.equal(getState.live,false);
   assert.equal(getState.source,'GET published GTFS shapes.txt');
   assert.equal(getState.enabled,true);
   const target=routes.routes.find(r=>r.segments.some(p=>p.length>1))||routes.routes[0];
   // Source line must contain map-relevant coordinates which are displayed
   // using the same live world projection as the actual OSM buildings.
   const coord=target.segments[0][Math.floor(target.segments[0].length/2)];
   await page.evaluate(p=>window.smallBakoSearchNavigate({lat:p[0],lon:p[1],zoom:1.8,suppressInfo:true}),coord);
   await page.waitForFunction(()=>window.smallBakoGetRoutesState().drawnSections>0,{timeout:9000});
   if(w>800){
    await page.locator('#getRouteSelect').selectOption(target.id);
    const chosen=await page.evaluate(()=>window.smallBakoGetRoutesState().chosen);
    assert.equal(chosen,target.id);
   }
   await page.locator('#getRoutesToggle').click();
   assert.equal((await page.evaluate(()=>window.smallBakoGetRoutesState())).enabled,false);
   if(errors.length)throw Error('JS page errors: '+errors.join(' | '));
   console.log('PASS:',w+'x'+h,parcels.parcels.length,'source-backed APN boundaries,',
      routes.routes.length,'real GET route geometries, selection and toggles');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
