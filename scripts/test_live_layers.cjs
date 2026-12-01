/* Browser-level smoke test for Small Bako's real place and flight layers. */
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:840}});
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready===true,{timeout:45000});
  console.log('Map geometry loaded:',await page.locator('#status').innerText());

  await page.locator('#businessToggle').click();
  await page.waitForFunction(()=>document.querySelectorAll('#businessList .businessItem').length>0,{timeout:30000});
  const count=await page.locator('#businessCount').innerText();
  console.log('Mapped businesses:',count);
  if(!count.includes('51 real mapped'))throw Error('Unexpected business count: '+count);
  await page.locator('#businessList .businessItem').first().click();
  const details=await page.locator('#businessDetail').innerText();
  if(!details.includes('OpenStreetMap'))throw Error('Place details lack source attribution');
  console.log('Selected real place:',details.replace(/\n/g,' ').slice(0,180));
  await page.locator('#businessClose').click();

  const navLayer=await page.locator('nav').evaluate(el=>Number.parseInt(getComputedStyle(el).zIndex,10));
  if(navLayer<5)throw Error('Bottom navigation is hidden behind an overlay');
  await page.locator('#aircraftToggle').click();
  if(await page.locator('#aircraftToggle').getAttribute('aria-pressed')!=='false')
   throw Error('Aircraft hide toggle did not update');
  await page.locator('#aircraftToggle').click();
  if(await page.locator('#aircraftToggle').getAttribute('aria-pressed')!=='true')
   throw Error('Aircraft show toggle did not update');
  await page.waitForFunction(()=>{
   const t=document.querySelector('#aircraftStatus')?.textContent||'';
   return /Observation|data outdated|feed unavailable|Awaiting aircraft/.test(t);
  },{timeout:12000});
  console.log('Aircraft status:',await page.locator('#aircraftStatus').innerText());
  await page.locator('#streetCheck').click();
  if(await page.locator('#streetCheck').getAttribute('aria-pressed')!=='true')
   throw Error('Street inspector conflict');
  console.log('Street inspection controls still operational');
  if(failures.length)throw Error('Browser JS errors: '+failures.join(' | '));
  console.log('PASS: Business map, aircraft layer, and map controls coexist.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
