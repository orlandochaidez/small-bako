/* CI safety guard: public Small Bako must not load paid Google 3D maps.
 * The remote Cloud Run service/API key still MUST be revoked separately.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const home=read('index.html');
assert(!fs.existsSync('three.html'),'Retired standalone Three.js viewer must remain removed');
assert(!fs.existsSync('main.js'),'Retired WebGL source must remain removed');
const direct=read('google-3d.html');
const photoreal=read('photoreal/index.html');
const app=read('photoreal/app.js');
const config=read('photoreal/config.js');
const backend=read('photoreal/server/index.mjs');

assert(!home.includes('google-3d.html'),'Main map must not link to retired paid viewer');
assert(!home.includes('three.html'),'Main map must not link to removed 3D miniature');
for(const [name,html] of [['google-3d.html',direct],['photoreal/index.html',photoreal]]){
 assert(/retired/i.test(html),name+' must clearly announce retirement');
 assert(!/Cesium(?:\.js)?|tile\.googleapis\.com|tileset|apiKey|keyForm|photoreal\/app\.js/i.test(html),
  name+' must not offer Google 3D tiles, key input or API loads');
 assert(!/https?:\/\/[^'"]*run\.app/i.test(html),name+' must not link to Cloud Run');
}
assert(direct.includes("localStorage.removeItem('small-bako-tiles-key-v1')"),
 'Retired direct viewer should clear its previously saved browser key');
for(const [name,code] of [['photoreal/app.js',app],['photoreal/config.js',config]]){
 assert(!/https?:\/\/[^'"]*run\.app|tile\.googleapis\.com|\/api\/tiles/.test(code),
 name+' must not reference the former paid proxy');
}
assert(!/GOOGLE_MAP_TILES_API_KEY|tile\.googleapis\.com|fetch\(|\/api\/tiles/.test(backend),
 'Retired backend source must not call Google or load the former key');
assert(/410/.test(backend),'Retired backend source must reject all requests with HTTP 410');
console.log('PASS: all published Google 3D viewers inert, no proxy URLs, key-free backend source');
