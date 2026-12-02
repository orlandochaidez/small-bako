/* UI geometry regression for Small Bako's docked compass, hamburger controls
 * and weather/business/property card combinations on phones, tablets & desktop.
 */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
function overlap(a,b,pad=2){
 return a&&b&&Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>pad&&
  Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>pad;
}
async function toolbarClick(page,id){
 if(!await page.locator('#mapMenu').isVisible())await page.locator('#menuToggle').click();
 await page.locator('#'+id).click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  for(const [width,height] of [[1600,900],[1280,840],[820,700],[768,700],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>window.smallBakoLayoutState?.().compassDocked,{timeout:10000});
   await page.waitForFunction(()=>window.smallBakoTrafficState?.()?.ready,{timeout:30000});
   const check=async phase=>{
    await page.waitForTimeout(130); // single deferred ResizeObserver + rAF layout
    const boxes=await page.evaluate(()=>{
     const ids=['header','#compassRose','#compassTip','#info','#bakoLive','#businessPanel','nav','aside'];
     const out={};
     for(const selector of ids){
      const el=document.querySelector(selector);
      const visible=el&&!el.hidden&&getComputedStyle(el).display!=='none';
      const r=visible?el.getBoundingClientRect():null;
      out[selector]={visible:!!visible,rect:r&&{x:r.x,y:r.y,width:r.width,height:r.height}};
     }
     out.navScrollWidth=document.querySelector('nav').scrollWidth;
     out.navClientWidth=document.querySelector('nav').clientWidth;
     return out;
    });
    const rect=k=>boxes[k].visible?boxes[k].rect:null;
    const pairs=[['header','nav'],['header','#bakoLive'],['header','#businessPanel'],
     ['#bakoLive','nav'],['#businessPanel','nav'],['#info','nav'],
     ['#info','header'],['#bakoLive','#businessPanel'],['#info','#bakoLive'],
     ['#info','#businessPanel'],['aside','header'],['aside','#bakoLive'],
     ['aside','#businessPanel'],['aside','nav'],['aside','#info']];
    for(const [a,b] of pairs){
     if(overlap(rect(a),rect(b),2))
      throw Error(width+'x'+height+' '+phase+': '+a+' overlaps '+b+
       ' — '+JSON.stringify({a:rect(a),b:rect(b)}));
    }
    const head=rect('header'),compass=rect('#compassRose');
    if(!head||!compass||compass.x<head.x-1||compass.x+compass.width>head.x+head.width+1||
       compass.y<head.y-1||compass.y+compass.height>head.y+head.height+1)
      throw Error(width+'x'+height+' '+phase+': compass not fully docked in header');
    if(compass.width>(width<=650?67:75)||compass.height>(width<=650?73:81))
      throw Error('Compass is too large on '+width+'x'+height+': '+JSON.stringify(compass));
    if(width<=800){
     const nav=rect('nav');
     const launcher=await page.locator('#menuToggle').boundingBox();
     if(!launcher||launcher.width>150||launcher.x+launcher.width>width+2||
        await page.locator('#mapMenu').isVisible())
      throw Error('Mobile UI must show only its compact menu launcher: '+JSON.stringify(launcher));
    }
    if(errors.length)throw Error(width+'x'+height+': JS errors '+errors.join(' | '));
   };
   await check('default');
   await page.locator('#compassRose').click();
   assert.equal(await page.locator('#compassRose').getAttribute('aria-expanded'),'true');
   await check('compass help open');
   await page.locator('#compassRose').click();
   await check('compass help closed');
   if(width<=800){
    await page.evaluate(()=>window.smallBakoInspectBuilding(59516616));
    await page.waitForFunction(()=>!document.getElementById('info').hidden&&
      document.getElementById('bakoLive').classList.contains('collapsed'),{timeout:12000});
    await check('property card & compact weather');
    await toolbarClick(page,'businessToggle');
    await page.waitForFunction(()=>!document.getElementById('businessPanel').hidden&&
      document.getElementById('info').hidden,{timeout:12000});
    await check('business card & compact weather');
    await page.locator('#liveCollapse').click();
    await page.waitForFunction(()=>document.getElementById('businessPanel').hidden&&
      !document.getElementById('bakoLive').classList.contains('collapsed'),{timeout:12000});
    await check('reopened full weather hides business panel');
   }else{
    await toolbarClick(page,'businessToggle');
    await check('full weather & business panel');
    await page.locator('#businessClose').click();
    await page.evaluate(()=>window.smallBakoInspectBuilding(59516616));
    await check('property info & weather');
   }
   console.log('PASS: '+width+'x'+height+' compass, navigation and non-overlapping panels');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
