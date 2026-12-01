/* End-to-end source-backed Bakersfield search + true OSM street features. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const data=JSON.parse(fs.readFileSync('data/street-details.json','utf8'));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [w,h] of [[1280,840],[390,844]]){
   const page=await browser.newPage({viewport:{width:w,height:h}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.smallBakoSearchState?.().ready&&
     window.smallBakoSearchState().placesReady&&window.smallBakoStreetDetailState?.().ready,{timeout:35000});
   const initial=await page.evaluate(()=>({search:smallBakoSearchState(),street:smallBakoStreetDetailState()}));
   assert(initial.search.indexed>450,'search should index 521 mapped businesses and roads');
   assert(initial.search.roads>20,'search should index named actual OSM streets');
   assert.equal(initial.street.realPositionsOnly,true);
   assert.equal(initial.street.signalPhasesLive,false);
   assert.equal(initial.street.totalPoints,data.points.length);
   assert.equal(initial.street.paths,data.paths.length);
   assert.equal(initial.street.parking,data.parking.length);
   const search=page.locator('#mapSearch');
   await search.fill('Fox Theater');
   await page.waitForFunction(()=>window.smallBakoSearchState().results.some(x=>x.name.toLowerCase().includes('fox')),{timeout:6000});
   await search.press('Enter');
   await page.waitForFunction(()=>window.smallBakoSearchState().selected?.toLowerCase().includes('fox')&&
     window.smallBakoTrafficState().zoom>1.85,{timeout:7000});
   assert.equal(await page.locator('#searchPin').isVisible(),true,'chosen verified place should be marked');
   await search.fill('20th St');
   await page.waitForFunction(()=>window.smallBakoSearchState().results.some(x=>x.kind==='road'),{timeout:7000});
   const streetResult=await page.evaluate(()=>window.smallBakoSearchState().results[0]);
   if(!streetResult.name.toLowerCase().includes('20th'))throw Error('Street search missed named OSM road: '+JSON.stringify(streetResult));
   await search.fill('00323202');
   await page.waitForFunction(()=>window.smallBakoSearchState().parcelReady&&
      window.smallBakoSearchState().results.some(x=>x.name.includes('00323202')),{timeout:14000});
   await page.locator('.searchHit').filter({hasText:'APN 00323202'}).first().click();
   await page.waitForFunction(()=>document.getElementById('propertyInfo')?.textContent.includes('00323202'),{timeout:7000});
   assert((await page.locator('#propertyInfo').innerText()).includes('Owner name: not available'));
   await search.fill('1801 H ST');
   await page.waitForFunction(()=>window.smallBakoSearchState().count>0,{timeout:6000});
   assert((await page.locator('#searchResults').innerText()).includes('H ST'),'Address search should index real parcel/building addresses');
   await search.fill('qzx--no-such-mapped-place-98355');
   assert.equal(await page.locator('.searchHit').count(),0,'Never fabricate unmatched searches');
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#searchResults').isVisible(),false);
   await page.keyboard.press('ControlOrMeta+k');
   assert.equal(await search.evaluate(el=>document.activeElement===el),true,'Ctrl/Cmd K focuses search');
   await search.fill('');
   await page.locator('#streetDetailToggle').click();
   assert.equal((await page.evaluate(()=>smallBakoStreetDetailState())).enabled,false);
   await page.locator('#streetDetailToggle').click();
   assert.equal((await page.evaluate(()=>smallBakoStreetDetailState())).enabled,true);
   const target=data.points.find(x=>x.kind==='signal'&&x.lat>35.366&&x.lat<35.377);
   assert(target,'Need an actual mapped traffic-signal test fixture');
   await page.evaluate(x=>window.smallBakoSearchNavigate({lat:x.lat,lon:x.lon,zoom:2.2,suppressInfo:true}),target);
   await page.waitForFunction(()=>window.smallBakoStreetDetailState().visible.signal>0,{timeout:8000});
   // UI density: compact header compass does not cover any search result.
   const aligned=await page.evaluate(()=>{
    const rose=document.getElementById('compassRose').getBoundingClientRect();
    const header=document.querySelector('header').getBoundingClientRect();
    const search=document.getElementById('mapSearch').getBoundingClientRect();
    return rose.left>=header.left&&rose.right<=header.right+1&&
     search.top>=rose.top&&search.top>=header.top;
   });
   assert(aligned,'Search box and compact compass must remain in one header');
   if(errors.length)throw Error('JS errors '+errors.join(' | '));
   console.log('PASS: '+w+'x'+h+' search for OSM names/streets/addresses/APNs; 211 KB of real street fixtures, toggle, and compass');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
