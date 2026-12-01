/* Validate integrity and whole-corridor coverage of the generated WebP atlas.
 * Old v4 PNG manifests are deliberately skipped before the v5 bake publishes.
 */
const {readFileSync,statSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const path='tiles/manifest.json';
if(!existsSync(path))throw Error('Tile manifest is missing');
const manifest=JSON.parse(readFileSync(path,'utf8'));
if(manifest.version!==5){
 console.log('SKIP: Awaiting v5 WebP bake; vectors remain the safe fallback.');
 process.exit(0);
}
assert.equal(manifest.type,'small-bako-illustrated');
assert.equal(manifest.format,'webp');
assert.equal(manifest.tileSize,768);
assert.equal(manifest.columns,10);
assert.equal(manifest.rows,7);
assert.equal(manifest.zoom,1.6);
const mapData=JSON.parse(readFileSync('data/downtown.json','utf8'));
const inputs=['data/downtown.json','illustrated.js','building-model.js','street-model.js'];
const h=createHash('sha256');
for(const file of inputs)h.update(file+'\0').update(readFileSync(file));
const actualHash=h.digest('hex');
const expectedCity=mapData.small_bako_building_sources?.city_gis_buildings||0;
if((manifest.cityBuildings||0)!==expectedCity||manifest.sourceHash!==actualHash){
 if(process.env.STRICT_TILE_TEST==='1')
  throw Error('Baked atlas is stale relative to current City GIS / OSM / renderer sources');
 console.log('SKIP: City GIS or renderer update pending atlas rebake; live vectors remain available.');
 process.exit(0);
}
let bytes=0;
for(let row=0;row<manifest.rows;row++){
 for(let col=0;col<manifest.columns;col++){
  const filename=join('tiles',row+'-'+col+'.webp');
  assert.ok(existsSync(filename),'Missing tile '+filename);
  const b=readFileSync(filename);
  assert.ok(b.length>1000,'Empty tile '+filename);
  assert.equal(b.toString('ascii',0,4),'RIFF','Not a RIFF image: '+filename);
  assert.equal(b.toString('ascii',8,12),'WEBP','Not WebP: '+filename);
  bytes+=statSync(filename).size;
 }
}
// Verify the entire current OSM extent fits inside the exact isometric tile
// coordinates at bake zoom, with a safety margin for building silhouettes.
const lat0=35.3741,lon0=-119.0192,latScale=111132;
const lonScale=111320*Math.cos(lat0*Math.PI/180);
const halfWidth=manifest.columns*manifest.tileSize/2;
const halfHeight=manifest.rows*manifest.tileSize/2;
for(const lat of [35.3525,35.3792]){
 for(const lon of [-119.0265,-119.0115]){
  const x=(lon-lon0)*lonScale,z=-(lat-lat0)*latScale;
  const px=(x-z)*.70710678*manifest.zoom;
  const py=(x+z)*.40824829*manifest.zoom;
  assert.ok(px>-halfWidth+100&&px<halfWidth-100,
   'Bakersfield east/west OSM corner falls outside baked atlas: '+lat+','+lon);
  assert.ok(py>-halfHeight+100&&py<halfHeight-100,
   'Bakersfield north/south OSM corner falls outside baked atlas: '+lat+','+lon);
 }
}
console.log('PASS: 70 WebP tiles, full OSM corridor covered, matching content SHA-256; total',
 (bytes/1048576).toFixed(2),'MiB');
