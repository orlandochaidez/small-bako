/* Browser-level smoke test for Small Bako's real place and flight layers. */
const {chromium}=require('playwright');
async function toolbarClick(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:840}});
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready===true,{timeout:45000});
  console.log('Map geometry loaded:',await page.locator('#status').innerText());
  // County APNs are matched using official City parcel polygons, not inferred
  // building/business owners. Display full sources and one-to-many parcels.
  const officialParcels=JSON.parse(require('node:fs').readFileSync('data/building-parcels.json','utf8'));
  if(officialParcels.matched_buildings<200||
     officialParcels.matched_buildings!==Object.keys(officialParcels.records).length)
   throw Error('Official parcel file incomplete');
  await page.evaluate(()=>window.smallBakoInspectBuilding(59516616));
  await page.waitForFunction(()=>window.smallBakoParcelState?.().loaded===true&&
    window.smallBakoParcelState().selectedBuildingId==='59516616',{timeout:12000});
  const foxParcel=await page.locator('#propertyInfo').innerText();
  if(!foxParcel.includes('Kern APN')||
     !officialParcels.records['59516616']?.parcels.some(x=>foxParcel.includes(x.apn))||
     !foxParcel.includes('Owner name: not available')||
     !foxParcel.includes('Kern County property search'))
   throw Error('Fox Theater property card lacks actual source-backed APN and ownership caveat: '+foxParcel);
  await page.evaluate(()=>window.smallBakoInspectBuilding(59480517));
  await page.waitForFunction(()=>window.smallBakoParcelState?.().selectedBuildingId==='59480517',{timeout:5000});
  const padreParcel=await page.locator('#propertyInfo').innerText();
  if(!officialParcels.records['59480517']?.parcels.some(x=>padreParcel.includes(x.apn)))
   throw Error('Padre Hotel APN lookup failed');
  const multiEntry=Object.entries(officialParcels.records).find(([id,r])=>
    r.association==='multiple_parcels'&&r.parcels.length>=2&&
    id.length>4&&Number.isFinite(Number(id)));
  if(!multiEntry)throw Error('Expected multiple-parcel matches for buildings spanning lot lines');
  const picked=await page.evaluate(id=>{
    const b=window.smallBakoTrafficState().buildings.find(x=>String(x.id)===id);
    if(b){window.smallBakoInspectBuilding(id);return true;}
    return false;
  },multiEntry[0]);
  if(!picked)throw Error('Multi-APN building absent from rendered map');
  await page.waitForFunction(id=>window.smallBakoParcelState?.().selectedBuildingId===id&&
    window.smallBakoParcelState().selectedParcels>=2,multiEntry[0],{timeout:5000});
  const multiText=await page.locator('#propertyInfo').innerText();
  if(!multiText.includes('multiple assessed land parcels')||
     !multiEntry[1].parcels.every(x=>multiText.includes(x.apn)))
   throw Error('Multi-parcel ownership disclaimer or APNs missing: '+multiText);
  console.log('PASS:',officialParcels.matched_buildings,
   'real city/county APN matches, source links, multi-parcel display, no invented owners');

  // The compass must follow geographic north in the isometric OSM projection;
  // it is not a device magnetometer or rotating-map control.
  await page.waitForFunction(()=>window.smallBakoCompassState?.().projectionReady===true,{timeout:10000});
  const compass=await page.evaluate(()=>{
   const status=window.smallBakoCompassState();
   const state=window.smallBakoTrafficState();
   const a=state.project(0,0,0),b=state.project(0,-100,0);
   const expected=(Math.atan2(b.x-a.x,-(b.y-a.y))*180/Math.PI+360)%360;
   const cardinal=[...document.querySelectorAll('#compassRose [data-cardinal]')]
    .map(el=>el.dataset.cardinal);
   return {...status,expected,cardinal,
    needle:document.getElementById('compassNeedle').style.transform};
  });
  if(Math.abs(compass.northDegrees-compass.expected)>0.15||
     Math.abs(compass.northDegrees-60)>0.5)
   throw Error('Compass points away from OSM true north: '+JSON.stringify(compass));
  if(!['N','E','S','W'].every((axis,index)=>Math.abs(compass.cardinalBearings[axis]-[60,120,240,300][index])<.5))
   throw Error('Isometric cardinal directions are not projected correctly: '+JSON.stringify(compass.cardinalBearings));
  if(compass.cardinal.join('')!=='NESW'||!compass.needle.includes('rotate(')||
     compass.deviceHeading||compass.mapRotates)
   throw Error('Compass needle or cardinal labels missing: '+JSON.stringify(compass));
  await page.locator('#compassRose').click();
  if(await page.locator('#compassRose').getAttribute('aria-expanded')!=='true'||
     !(await page.locator('#compassTip').innerText()).includes('isometric'))
   throw Error('Compass direction explanation failed to open');
  await page.keyboard.press('Escape');
  if(await page.locator('#compassRose').getAttribute('aria-expanded')!=='false')
   throw Error('Compass explanation did not close on Escape');
  console.log('PASS: True-north isometric compass, accessible labels, details and Escape');
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  try{
   await mobile.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await mobile.locator('#compassRose').waitFor({state:'visible',timeout:10000});
   const rect=await mobile.locator('#compassRose').boundingBox();
   if(!rect||rect.x<0||rect.y<0||rect.x+rect.width>390||rect.y+rect.height>844)
    throw Error('Compass is outside the mobile viewport: '+JSON.stringify(rect));
   await mobile.locator('#compassRose').click();
   if(await mobile.locator('#compassRose').getAttribute('aria-expanded')!=='true')
    throw Error('Mobile compass help is not clickable');
   console.log('PASS: Compass is visible and interactive on mobile layouts');
  }finally{await mobile.close();}




  // A completed v5 bake must render actual images without downloading the
  // whole 70-tile atlas. The page still has vector fallback for older v4 builds.
  const tileManifest=require('../tiles/manifest.json');
  const {createHash}=require('node:crypto');
  const {readFileSync}=require('node:fs');
  const hash=createHash('sha256');
  for(const file of ['data/downtown.json','illustrated.js','building-model.js','street-model.js'])
   hash.update(file+'\0').update(readFileSync(file));
  const mapData=JSON.parse(readFileSync('data/downtown.json','utf8'));
  const cityCount=mapData.small_bako_building_sources?.city_gis_buildings||0;
  const atlasMatches=tileManifest.version===5&&tileManifest.sourceHash===hash.digest('hex')&&
   (tileManifest.cityBuildings||0)===cityCount;
  const geometry=await page.evaluate(()=>window.smallBakoRenderStats());
  if(geometry.cityBuildings!==cityCount||geometry.buildingsTotal<3700+cityCount)
   throw Error('City GIS buildings were not loaded into the real isometric geometry: '+JSON.stringify(geometry));
  console.log('Real buildings:',geometry.buildingsTotal,'including',cityCount,'official city GIS footprints');
  // Property-card tests focus buildings at 2.3x where vectors are intentional.
  // Return to downtown's tile-level zoom before asserting that baked tiles render.
  await page.keyboard.press('0');
  if(atlasMatches){
   await page.waitForFunction(()=>window.smallBakoTileState?.().mode==='tiles',{timeout:30000});
   const startTiles=await page.evaluate(()=>window.smallBakoTileState());
   if(startTiles.visibleTiles<1||startTiles.frameCount<1||startTiles.loadedTiles>=70)
    throw Error('Atlas was not progressively displayed: '+JSON.stringify(startTiles));
   if(startTiles.failedTiles)throw Error('Some required tiles could not load');
   console.log('Lazy baked tile preview:',startTiles.visibleTiles,'visible,',startTiles.loadedTiles,
    'cached / 70 total');
   await page.evaluate(()=>window.smallBakoSearchNavigate({lat:35.3543,lon:-119.0192,zoom:1.1,suppressInfo:true}));
   await page.waitForFunction(()=>window.smallBakoTileState?.().mode==='tiles',{timeout:30000});
   await toolbarClick(page,'wholeArea');
   await page.waitForFunction(()=>window.smallBakoTileState?.().mode==='tiles',{timeout:30000});
   const southernTiles=await page.evaluate(()=>window.smallBakoTileState());
   if(southernTiles.frameCount<=startTiles.frameCount)
    throw Error('Did not paint baked tiles while navigating south');
   await page.keyboard.press('0');
   console.log('PASS: Lazy WebP atlas shows downtown, Brundage and full corridor');
  }else{
   console.log('Atlas is rebuilding; current OSM + city GIS geometry renders as vectors until new WebP imagery passes validation');
  }

  // Performance regression: fast pan/zoom keeps OSM coordinates but draws
  // only visible geometry; a brief idle restores full façade detail.
  await page.evaluate(()=>window.smallBakoInspectBuilding(59480517));
  await page.waitForFunction(()=>window.smallBakoRenderStats?.().visibleBuildings>0,{timeout:12000});
  await page.waitForTimeout(250);
  const closeView=await page.evaluate(()=>window.smallBakoRenderStats());
  if(closeView.visibleBuildings>=closeView.buildingsTotal)
   throw Error('Pan performance: offscreen buildings are not culled');
  if(closeView.visibleRoads>=closeView.roadsTotal)
   throw Error('Pan performance: offscreen roads are not culled');
  if(closeView.dpr>1.51)throw Error('Canvas backing resolution is too expensive on Retina screens');
  console.log('Visible scene geometry:',closeView.visibleBuildings,'/',closeView.buildingsTotal,
    'buildings and',closeView.visibleRoads,'/',closeView.roadsTotal,'roads ·',
    'render',closeView.lastDrawMs,'ms');
  await page.keyboard.press('0');
  const initialZoom=(await page.evaluate(()=>window.smallBakoRenderStats())).zoom;
  await page.mouse.move(600,490);
  for(let i=0;i<12;i++)await page.mouse.wheel(0,2);
  await page.waitForTimeout(260);
  const zoomStats=await page.evaluate(()=>window.smallBakoRenderStats());
  if(!(zoomStats.zoom<initialZoom&&zoomStats.zoom>initialZoom*.85))
   throw Error('Trackpad wheel moved by a fixed large zoom step: '+zoomStats.zoom+' vs '+initialZoom);
  if(zoomStats.fastRenderCount<1)
   throw Error('Expected lightweight fast-interaction frames during wheel scrolling');
  if(zoomStats.fastFrame)
   throw Error('Full miniature façade details were not restored after the user stopped scrolling');
  await page.mouse.move(650,500);
  await page.mouse.down();
  await page.mouse.move(710,515,{steps:9});
  await page.mouse.up();
  await page.waitForTimeout(300);
  const dragStats=await page.evaluate(()=>window.smallBakoRenderStats());
  if(dragStats.fastFrame||dragStats.lastDrawMs<0)
   throw Error('Map did not settle from fast-drag preview into full detail');
  console.log('PASS: Coalesced wheel/pan, visible-only OSM geometry, and detailed idle redraw');
  await page.keyboard.press('0');


  // Real place names should be discoverable without first opening the
  // directory. Only mapped OSM / Overture names are drawn, with collision caps.
  await page.waitForFunction(()=>window.smallBakoPlaceNameState?.().loaded>100,{timeout:30000});
  await page.keyboard.press('0');
  await page.waitForFunction(()=>window.smallBakoPlaceNameState?.().visible>0,{timeout:15000});
  const names=await page.evaluate(()=>window.smallBakoPlaceNameState());
  if(!names.enabled||names.loaded<100||names.visible>37||
     names.labels.some(p=>!['osm','overture'].includes(p.source)))
   throw Error('Source-backed business labels missing or overcrowded: '+JSON.stringify(names).slice(0,600));
  await toolbarClick(page,'placeNamesToggle');
  await page.waitForFunction(()=>window.smallBakoPlaceNameState?.().visible===0,{timeout:4000});
  await toolbarClick(page,'placeNamesToggle');
  await page.waitForFunction(()=>window.smallBakoPlaceNameState?.().visible>0,{timeout:4000});
  console.log('PASS: '+names.loaded+' mapped place records; sparse, toggleable real name labels on city map');
  await toolbarClick(page,'businessToggle');
  await page.waitForFunction(()=>document.querySelectorAll('#businessList .businessItem').length>0,{timeout:30000});
  const count=await page.locator('#businessCount').innerText();
  console.log('Mapped businesses:',count);
  const total=Number(count.match(/of\s+(\d+)\s+mapped places/)?.[1]);
  if(!Number.isFinite(total)||total<51)throw Error('Unexpected mapped business count: '+count);
  await page.locator('#businessFilter').selectOption('lodging');
  await page.locator('#businessSearch').fill('Padre');
  const first=page.locator('#businessList .businessItem').first();
  await first.waitFor();
  if(!(await first.innerText()).includes('Padre'))throw Error('Business filtering/search failed');
  await first.click();
  const details=await page.locator('#businessDetail').innerText();
  if(!details.includes('OpenStreetMap')&&!details.includes('Overture'))throw Error('Place details lack source attribution');
  if(!details.includes('Directions'))throw Error('Directions link missing');
  console.log('Selected real place:',details.replace(/\n/g,' ').slice(0,180));
  await page.locator('#businessDetail .businessSave').click();
  await page.locator('#businessFavorites').check();
  if(await page.locator('#businessList .businessItem').count()!==1)throw Error('Saved places filter broken');
  await page.locator('#businessFavorites').uncheck();
  await page.locator('#storefrontTour').click();
  await page.waitForFunction(()=>window.smallBakoStorefrontState?.().visible>0,{timeout:12000});
  const storefronts=await page.evaluate(()=>window.smallBakoStorefrontState());
  if(!storefronts.artEnabled||!storefronts.cards.some(c=>c.name==='Padre Hotel'&&c.buildingId===59480517))
   throw Error('A mapped building-linked Padre storefront was not drawn: '+JSON.stringify(storefronts));
  const card=storefronts.cards.find(c=>c.name==='Padre Hotel');
  const hasArtwork=await page.evaluate(({x,y})=>{
   const c=document.getElementById('businessLayer');
   const context=c.getContext('2d');
   const scale=c.width/innerWidth;
   const pixel=context.getImageData(Math.round(x*scale),Math.round(y*scale),1,1).data;
   return pixel[3]>0;
  },{x:card.box.x+card.box.w/2,y:card.box.y+8});
  if(!hasArtwork)throw Error('Miniature storefront was not actually painted on the map canvas');
  // The transparent business canvas allows click-through to the base map.
  await page.mouse.click(card.box.x+card.box.w/2,card.box.y+card.box.h/2);
  if(!(await page.locator('#businessDetail').innerText()).includes('Padre Hotel'))
   throw Error('Clicking an illustrated storefront did not open the mapped business');
  await page.locator('#storefrontToggle').uncheck();
  await page.waitForFunction(()=>window.smallBakoStorefrontState?.().visible===0,{timeout:5000});
  await page.locator('#storefrontToggle').check();
  await page.waitForFunction(()=>window.smallBakoStorefrontState?.().visible>0,{timeout:5000});
  console.log('Illustrated signs:',storefronts.visible,'building matches:',storefronts.matchedBuildings);
  await page.locator('#businessFilter').selectOption('all');
  await page.locator('#businessSearch').fill('');
  const download=page.waitForEvent('download');
  await page.locator('#businessExport').click();
  const savedFile=await download;
  if(!savedFile.suggestedFilename().endsWith('.csv'))throw Error('CSV export broken');
  await page.locator('#businessClose').click();

  // Real rail geometry is served from OSM, never invented inside the browser.
  await page.waitForFunction(()=>window.smallBakoTransitState?.().railSegments>0,{timeout:30000});
  const transit=await page.evaluate(()=>window.smallBakoTransitState());
  console.log('Mapped transit geometry / scene:',transit.railSegments,
    'rail segments,',transit.sceneBusCount,'scene buses,',transit.sceneTrainCount,'scene trains');
  if(!transit.sceneBusCount||!transit.sceneTrainCount)throw Error('Transit scenes missing mapped road/rail geometry');
  if(!transit.busOn||!transit.trainOn)throw Error('Transit toggles did not initialize');
  if(await page.locator('#transportLayer').evaluate(c=>c.width<100||c.height<100))
   throw Error('Transit overlay canvas was not initialized');
  const sourceText=await page.locator('.transitSource').innerText();
  if(!sourceText.includes('Amtraker')||!sourceText.includes('GET')||!sourceText.includes('simulated'))
   throw Error('Transit data attribution or simulation disclosure missing');
  await toolbarClick(page,'busToggle');
  if((await page.evaluate(()=>window.smallBakoTransitState())).busOn)throw Error('Bus toggle did not hide buses');
  await toolbarClick(page,'busToggle');
  if(!(await page.evaluate(()=>window.smallBakoTransitState())).busOn)throw Error('Bus toggle did not restore buses');
  await toolbarClick(page,'trainToggle');
  if((await page.evaluate(()=>window.smallBakoTransitState())).trainOn)throw Error('Train toggle did not hide trains');
  await toolbarClick(page,'trainToggle');
  if(!(await page.evaluate(()=>window.smallBakoTransitState())).trainOn)throw Error('Train toggle did not restore trains');
  await page.locator('#transitSceneToggle').click();
  if((await page.evaluate(()=>window.smallBakoTransitState())).sceneOn)throw Error('Simulated motion switch did not turn off');
  await page.locator('#transitSceneToggle').click();
  if(!(await page.evaluate(()=>window.smallBakoTransitState())).sceneOn)throw Error('Simulated motion switch did not restore animation');
  console.log('PASS: Mapped rail lines, local scene motion and real-feed controls coexist.');

  // The displayed stop markers and route assignments come from GET published GTFS.
  await page.waitForFunction(()=>window.smallBakoStopsState?.().loaded===true,{timeout:30000});
  const mappedStops=await page.evaluate(()=>window.smallBakoStopsState());
  if(mappedStops.stops<20||mappedStops.routes<10||!mappedStops.enabled)
   throw Error('Published GET stop/route data missing: '+JSON.stringify(mappedStops));
  console.log('GET agency map:',mappedStops.stops,'stops,',mappedStops.routes,'routes');
  await page.locator('#stopTour').click();
  await page.waitForFunction(()=>Boolean(window.smallBakoStopsState?.().selectedId),{timeout:5000});
  const hubText=await page.locator('#stopDetail').innerText();
  if(!hubText.includes('Downtown Transit Center')||!hubText.includes('route connections:')||
     !hubText.includes('not live arrivals'))
   throw Error('Downtown stop detail lacks agency route info: '+hubText);
  await page.locator('#stopsToggle').click();
  if((await page.evaluate(()=>window.smallBakoStopsState())).enabled)
   throw Error('Bus stop toggle did not hide official stop markers');
  await page.locator('#stopsToggle').click();
  if(!(await page.evaluate(()=>window.smallBakoStopsState())).enabled)
   throw Error('Bus stop toggle did not restore official stop markers');
  const station=await page.locator('#amtrakNearby').innerText();
  if(!station.includes('601 Truxtun')||!station.includes('outside illustrated map boundary'))
   throw Error('The real Amtrak station should not be falsely pinned inside unmapped streets');

  // Time-driven day/night must always be available, even when weather is offline.
  await page.waitForFunction(()=>Boolean(window.smallBakoLightingState),{timeout:5000});
  await page.locator('[data-lighting-mode="night"]').click();
  await page.waitForFunction(()=>window.smallBakoLightingState?.().night===1,{timeout:5000});
  const nightState=await page.evaluate(()=>window.smallBakoLightingState());
  if(nightState.mode!=='night'||!nightState.cityTime)
   throw Error('Bakersfield lighting did not switch to night preview');
  const nightTint=await page.locator('#lightingLayer').evaluate(canvas=>{
    const ctx=canvas.getContext('2d'),scale=canvas.width/innerWidth;
    return ctx.getImageData(Math.floor(innerWidth*.5*scale),Math.floor(innerHeight*.5*scale),1,1).data[3];
  });
  if(nightTint<60)throw Error('Night lighting does not paint a translucent map tint');
  await page.locator('[data-lighting-mode="sunset"]').click();
  await page.waitForFunction(()=>window.smallBakoLightingState?.().mode==='sunset',{timeout:5000});
  await page.locator('[data-lighting-mode="auto"]').click();
  await page.waitForFunction(()=>window.smallBakoLightingState?.().mode==='auto',{timeout:5000});
  if(!(await page.locator('#lightingNote').innerText()).includes('Bakersfield'))
   throw Error('Lighting does not identify Bakersfield local clock');
  console.log('PASS: Actual GET stops/routes, nearby Amtrak boundary and Bakersfield lighting controls.');

  const navLayer=await page.locator('nav').evaluate(el=>Number.parseInt(getComputedStyle(el).zIndex,10));
  if(navLayer<5)throw Error('Bottom navigation is hidden behind an overlay');
  await toolbarClick(page,'aircraftToggle');
  if(await page.locator('#aircraftToggle').getAttribute('aria-pressed')!=='false')
   throw Error('Aircraft hide toggle did not update');
  await toolbarClick(page,'aircraftToggle');
  if(await page.locator('#aircraftToggle').getAttribute('aria-pressed')!=='true')
   throw Error('Aircraft show toggle did not update');
  await page.waitForFunction(()=>{
   const t=document.querySelector('#aircraftStatus')?.textContent||'';
   return /Observation|data outdated|feed unavailable|Awaiting aircraft/.test(t);
  },{timeout:12000});
  console.log('Aircraft status:',await page.locator('#aircraftStatus').innerText());
  await toolbarClick(page,'streetCheck');
  if(await page.locator('#streetCheck').getAttribute('aria-pressed')!=='true')
   throw Error('Street inspector conflict');
  console.log('Street inspection controls still operational');
  if(failures.length)throw Error('Browser JS errors: '+failures.join(' | '));
  console.log('PASS: Business map, aircraft layer, and map controls coexist.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
