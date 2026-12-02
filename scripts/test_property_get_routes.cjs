/* End-to-end property explorer and real published GET route line assertions. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const parcels=JSON.parse(fs.readFileSync('data/property-outlines.json','utf8'));
const routes=JSON.parse(fs.readFileSync('data/get-route-shapes.json','utf8'));
assert(parcels.parcels.length>=350);
assert(routes.routes.length>=2);
assert(parcels.parcels.every(p=>/^\d{8}$/.test(p.apn)&&p.geometry.length>=4));
if(parcels.classification_complete===true){
 assert(parcels.parcels.length>=2200);
 assert(parcels.parcels.every(p=>typeof p.has_mapped_building==='boolean'));
 assert.equal(parcels.candidate_count,parcels.parcels.filter(p=>p.has_mapped_building===false).length);
 assert(parcels.candidate_count>=20);
 assert.equal(new Set(parcels.parcels.map(p=>p.apn)).size,parcels.parcels.length);
}
assert(routes.routes.every(r=>r.segments.length&&/^#[\da-fA-F]{6}$/.test(r.color)));
async function toolbarClick(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [w,h] of [[1280,840],[390,844]]){
   const page=await browser.newPage({viewport:{width:w,height:h}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready,{timeout:35000});
   await toolbarClick(page,'propertyExplorerToggle');
   await page.waitForFunction(()=>window.smallBakoPropertyState?.().ready,{timeout:15000});
   const initial=await page.evaluate(()=>window.smallBakoPropertyState());
   assert.equal(initial.ownerData,false);
   assert.equal(initial.parcelCount,parcels.parcels.length);
   assert.equal(initial.enabled,true);
   assert.equal(await page.locator('#propertyFilters').isVisible(),true);
   assert.equal(initial.classificationReady,parcels.classification_complete===true);
   const candidateInput=page.locator('#candidateOnly');
   if(parcels.classification_complete===true){
    assert.equal(await candidateInput.isEnabled(),true);
    assert.equal(initial.candidateCount,parcels.candidate_count);
    await candidateInput.check();
    assert.equal((await page.evaluate(()=>window.smallBakoPropertyState())).candidateOnly,true);
    assert.equal((await page.evaluate(()=>window.smallBakoPropertyState())).matchingCount,parcels.candidate_count);
    await page.locator('#propertyMinArea').selectOption('5000');
    const expected=parcels.parcels.filter(p=>!p.has_mapped_building&&p.approx_sqft>=5000).length;
    assert.equal((await page.evaluate(()=>window.smallBakoPropertyState())).matchingCount,expected);
    await page.locator('#propertyMinArea').selectOption('0');
    await candidateInput.uncheck();
   }else{
    // First-time visitors may still see the previously published, unclassified
    // building-linked snapshot until the scheduled GIS refresh completes.
    assert.equal(await candidateInput.isDisabled(),true);
   }
   // The City GIS Fox Theater land parcel is known to have a building match.
   const apn=parcels.parcels.find(p=>p.apn==='00323202')?.apn||parcels.parcels[0].apn;
   assert.equal(await page.evaluate(apn=>window.SmallBakoPropertyExplorer.showApn(apn),apn),true);
   assert((await page.locator('#info').innerText()).includes(apn));
   assert((await page.locator('#info').innerText()).includes('Owner names are NOT available'));
   const card=await page.locator('#info').innerText();
   assert(card.includes('Kern County property search'));
   if(w>800){
    // Simulate a real pointer tap inside the Fox Theater's official polygon.
    // Only GIS parcel geometry, not the building's business name, can match.
    await toolbarClick(page,'propertyExplorerToggle');
    await toolbarClick(page,'propertyExplorerToggle');
    assert.equal((await page.evaluate(()=>window.smallBakoPropertyState())).selectedApn,null);
    const parcel=parcels.parcels.find(p=>p.apn==='00323202');
    assert(parcel,'Expected Fox Theater parcel in county GIS geometry');
    const core=parcel.geometry.slice(0,-1);
    const lat=core.reduce((n,p)=>n+p[0],0)/core.length;
    const lon=core.reduce((n,p)=>n+p[1],0)/core.length;
    await page.evaluate(p=>window.smallBakoSearchNavigate({lat:p.lat,lon:p.lon,zoom:2.3,suppressInfo:true}),{lat,lon});
    await page.waitForFunction(()=>window.smallBakoTrafficState().zoom>2.2,{timeout:8000});
    const point=await page.evaluate(p=>{
     const origin={lat:35.3741,lon:-119.0192};
     return window.smallBakoTrafficState().project(
      (p.lon-origin.lon)*111320*Math.cos(origin.lat*Math.PI/180),
      -(p.lat-origin.lat)*111132,0);
    },{lat,lon});
    assert(point.x>390&&point.x<w-300,'Pointer test parcel center must not be hidden by side panels');
    await page.mouse.click(point.x,point.y);
    await page.waitForFunction(()=>window.smallBakoPropertyState().selectedApn==='00323202',{timeout:6000});
    assert((await page.locator('#info').innerText()).includes('00323202'));
   }
   // Switch off: mapped highlights must disappear without affecting map.
   await toolbarClick(page,'propertyExplorerToggle');
   assert.equal((await page.evaluate(()=>window.smallBakoPropertyState())).enabled,false);
   assert.equal(await page.locator('#propertyFilters').isVisible(),false);
   // GET route selector is based on agency GTFS shape records, not vehicles.
   await toolbarClick(page,'getRoutesToggle');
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
   await toolbarClick(page,'getRoutesToggle');
   assert.equal((await page.evaluate(()=>window.smallBakoGetRoutesState())).enabled,false);
   if(errors.length)throw Error('JS page errors: '+errors.join(' | '));
   console.log('PASS:',w+'x'+h,parcels.parcels.length,'source-backed APN boundaries,',
      routes.routes.length,'real GET route geometries, selection and toggles');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
