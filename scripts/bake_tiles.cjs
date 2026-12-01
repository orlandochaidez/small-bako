/* Bake original Canvas/OSM illustration into 70 cacheable WebP tiles.
 * No external imagery, inferred map data, or AI artwork.
 * A 10x7 atlas at 1.6x covers Downtown through Brundage Lane.
 */
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync,readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const SIZE=768,COLS=10,ROWS=7,ZOOM=1.6,VERSION=5;
const mapData=JSON.parse(readFileSync('data/downtown.json','utf8'));
const cityBuildings=Number(mapData.small_bako_building_sources?.city_gis_buildings||0);
const files=['data/downtown.json','illustrated.js','building-model.js','street-model.js'];
const sourceHash=createHash('sha256');
for(const file of files)sourceHash.update(file+'\0').update(readFileSync(file));
const fingerprint=sourceHash.digest('hex');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:SIZE,height:SIZE},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/?bake=1',{waitUntil:'load',timeout:60000});
  await page.waitForFunction(()=>typeof window.smallBakoBakeTile==='function',{timeout:60000});
  const shape=await page.evaluate(()=>window.smallBakoRenderStats?.());
  if(!shape||shape.buildingsTotal<3000||shape.roadsTotal<500)
   throw Error('Map input incomplete; refusing to bake stale geometry: '+JSON.stringify(shape));
  const folder=join(process.cwd(),'tiles');
  mkdirSync(folder,{recursive:true});
  let bytes=0;
  for(let row=0;row<ROWS;row++){
   for(let col=0;col<COLS;col++){
    const encoded=await page.evaluate(([c,r])=>window.smallBakoBakeTile(c,r),[col,row]);
    if(typeof encoded!=='string'||!encoded.startsWith('data:image/webp;base64,'))
     throw Error('Browser failed to export WebP tile '+row+'-'+col);
    const image=Buffer.from(encoded.substring('data:image/webp;base64,'.length),'base64');
    if(image.length<1000||image.toString('ascii',0,4)!=='RIFF'||image.toString('ascii',8,12)!=='WEBP')
     throw Error('Invalid WebP data for tile '+row+'-'+col);
    writeFileSync(join(folder,row+'-'+col+'.webp'),image);
    bytes+=image.length;
    console.log('Baked',row+'-'+col+'.webp',Math.round(image.length/1024)+' KiB');
   }
  }
  if(errors.length)throw Error('Canvas bake errors: '+errors.join(' | '));
  const manifest={
   type:'small-bako-illustrated',version:VERSION,
   tileSize:SIZE,columns:COLS,rows:ROWS,zoom:ZOOM,format:'webp',cityBuildings,
   sourceHash:fingerprint,sourceFiles:files,
   coverage:'Downtown Bakersfield to Brundage Lane',
   source:'OpenStreetMap contributors',licenseNotice:'© OpenStreetMap contributors · ODbL',
  };
  writeFileSync(join(folder,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log('PASS:',ROWS*COLS,'tiles covering the Small Bako corridor,',Math.round(bytes/1024/1024*10)/10,
   'MiB compressed; City GIS buildings:',cityBuildings,'; input SHA-256',fingerprint.slice(0,16));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
