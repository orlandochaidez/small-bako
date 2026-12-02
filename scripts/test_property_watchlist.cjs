/* Browser e2e: optional browser-local APN watchlist, research notes, zone sample,
 * export/import, persistence, desktop/mobile map navigation and private data.
 */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const parcels=JSON.parse(fs.readFileSync('data/property-outlines.json','utf8'));
const zones=JSON.parse(fs.readFileSync('data/zoning.json','utf8'));
assert(parcels.parcels.length>2200);
assert(zones.features.length>100);
const sample=parcels.parcels.find(x=>x.apn==='00323202')||parcels.parcels[0];
async function toolbarClick(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [width,height] of [[1280,840],[390,844]]){
   const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
   const page=await context.newPage();
   const errors=[],zoningRequests=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(r.url().includes('/data/zoning.json'))zoningRequests.push(r.url());});
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready,{timeout:45000});
   assert.equal((await page.evaluate(()=>window.smallBakoWatchlistState())).count,0);
   assert.equal(await page.locator('#watchlistPanel').isVisible(),false);
   assert.equal(zoningRequests.length,0,'Watchlist must not fetch zoning on page start');
   await toolbarClick(page,'propertyExplorerToggle');
   await page.waitForFunction(()=>window.smallBakoPropertyState?.()?.ready,{timeout:15000});
   assert.equal(await page.evaluate(apn=>window.SmallBakoPropertyExplorer.showApn(apn),sample.apn),true);
   assert.equal(await page.locator('#info .watchlistSave').count(),1);
   await page.locator('#info .watchlistSave').click();
   await page.waitForFunction(()=>window.smallBakoWatchlistState().count===1);
   assert((await page.locator('#watchlistToggle').innerText()).includes('(1)'));
   assert.equal(zoningRequests.length,1,'Saved record lazily requests City zone snapshot once');
   await page.waitForFunction(()=>window.smallBakoWatchlistState().sampledZoningCount===1,{timeout:18000});
   await toolbarClick(page,'watchlistToggle');
   assert.equal(await page.locator('#watchlistPanel').isVisible(),true);
   await page.locator('#watchlistItems button').filter({hasText:'Edit research'}).first().click();
   assert((await page.locator('#watchlistZone').innerText()).includes('Point-sampled only'));
   await page.locator('#watchlistStage').selectOption('Due diligence');
   await page.locator('#watchlistOwnerStatus').selectOption('Researching');
   await page.locator('#watchlistOwnerNotes').fill('APN verified against official assessor search; ownership requires follow-up.');
   await page.locator('#watchlistDealNotes').fill('Investigate street access and utility availability.');
   await page.locator('#watchlistOffer').fill('45000');
   await page.locator('#watchlistResale').fill('90000');
   await page.locator('#watchlistSaveNotes').click();
   const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('small-bako-parcel-watchlist-v1')));
   assert.equal(stored.length,1);
   assert.equal(stored[0].apn,sample.apn);
   assert.equal(stored[0].stage,'Due diligence');
   assert.equal(stored[0].ownerStatus,'Researching');
   assert.equal(stored[0].targetOffer,45000);
   assert.equal(stored[0].resale,90000);
   assert.equal(stored[0].zone?.state==='matched'||stored[0].zone?.state==='not_mapped',true);
   // Explicit backups and spreadsheets, never an automatic GitHub publication.
   const jsonAwait=page.waitForEvent('download');
   await page.locator('#watchlistBackup').click();
   const jsonDownload=await jsonAwait;
   assert.equal(jsonDownload.suggestedFilename(),'small-bako-watchlist.json');
   const backup=JSON.parse(fs.readFileSync(await jsonDownload.path(),'utf8'));
   assert.equal(backup.format,'small-bako-watchlist');
   assert.equal(backup.items[0].dealNotes,'Investigate street access and utility availability.');
   const csvAwait=page.waitForEvent('download');
   await page.locator('#watchlistCSV').click();
   const csvDownload=await csvAwait;
   assert.equal(csvDownload.suggestedFilename(),'small-bako-watchlist.csv');
   const csv=fs.readFileSync(await csvDownload.path(),'utf8');
   assert(csv.includes(sample.apn));assert(csv.includes('Due diligence'));
   await page.locator('#watchlistRemove').click({force:true});
   // Test confirm path via browser dialog.
   // Dialog auto-dismisses without handler; install it before clicking again.
   assert.equal((await page.evaluate(()=>window.smallBakoWatchlistState())).count,1);
   page.on('dialog',dialog=>dialog.accept());
   await page.locator('#watchlistRemove').click();
   assert.equal((await page.evaluate(()=>window.smallBakoWatchlistState())).count,0);
   await page.locator('#watchlistImport').setInputFiles(await jsonDownload.path());
   await page.waitForFunction(()=>window.smallBakoWatchlistState().count===1);
   assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('small-bako-parcel-watchlist-v1'))))[0].ownerStatus,'Researching');
   // Refresh restores private data without re-requesting zoning immediately.
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready,{timeout:45000});
   assert.equal((await page.evaluate(()=>window.smallBakoWatchlistState())).count,1);
   assert.equal(await page.locator('#watchlistPanel').isVisible(),false);
   assert.equal((await page.locator('#watchlistToggle').innerText()).includes('(1)'),true);
   await toolbarClick(page,'watchlistToggle');
   await page.locator('#watchlistItems button').filter({hasText:'Edit research'}).first().click();
   assert.equal(await page.locator('#watchlistStage').inputValue(),'Due diligence');
   assert.equal(await page.locator('#watchlistOffer').inputValue(),'45000');
   assert((await page.locator('#watchlistDealNotes').inputValue()).includes('utility availability'));
   await page.locator('#watchlistItems button').filter({hasText:'Locate on map'}).first().click();
   await page.waitForFunction(()=>window.smallBakoPropertyState?.().enabled&&window.smallBakoPropertyState?.().ready,{timeout:15000});
   assert.equal(await page.locator('#watchlistPanel').isVisible(),false);
   await page.waitForFunction(apn=>window.smallBakoPropertyState().selectedApn===apn,sample.apn,{timeout:15000});
   assert((await page.locator('#info').innerText()).includes(sample.apn));
   if(errors.length)throw Error('Browser errors: '+errors.join(' | '));
   console.log('PASS: '+width+'x'+height+' watchlist, browser-only notes, zoning point sample, export, backup, restore and navigation');
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
