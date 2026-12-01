/* Produces persistent illustrations using OSM + browser Canvas only.
 * No Google imagery, tile requests, paid APIs, or AI rendering.
 */
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
  try{
    const page=await browser.newPage({viewport:{width:768,height:768},deviceScaleFactor:1});
    page.on('pageerror',e=>console.error('Browser JS error:',e.message));
    const url='http://127.0.0.1:8765/?bake=1';
    await page.goto(url,{waitUntil:'load',timeout:60000});
    await page.waitForFunction(()=>typeof window.smallBakoBakeTile==='function',{timeout:45000});
    const target=join(process.cwd(),'tiles');mkdirSync(target,{recursive:true});
    for(let row=0;row<4;row++){
      for(let col=0;col<4;col++){
        const data=await page.evaluate(([c,r])=>window.smallBakoBakeTile(c,r),[col,row]);
        const image=Buffer.from(data.replace(/^data:image\/png;base64,/,''),'base64');
        if(image.length<1000)throw Error('Empty or invalid tile '+row+'-'+col);
        writeFileSync(join(target,row+'-'+col+'.png'),image);
        console.log('Baked illustrated tile',row,col,Math.round(image.length/1024)+' KB');
      }
    }
    writeFileSync(join(target,'manifest.json'),JSON.stringify({
      type:'small-bako-illustrated',version:4,tileSize:768,columns:4,rows:4,zoom:2,
      source:'OpenStreetMap contributors',licenseNotice:'© OpenStreetMap contributors · ODbL'
    },null,2)+'\n');
    console.log('Baked 16 static tiles.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
