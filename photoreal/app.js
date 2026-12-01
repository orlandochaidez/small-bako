/* Small Bako Live Photoreal. Public keyless frontend, Google tiles via Cloud Run proxy. */
(()=>{
 'use strict';
 const status=document.querySelector('#status'),backend='https://small-bako-tiles-491586276944.us-west2.run.app';
 const center={lon:-119.0187,lat:35.3733};
 const ui={zoomIn:document.querySelector('#zoomIn'),zoomOut:document.querySelector('#zoomOut'),home:document.querySelector('#home'),mode:document.querySelector('#mode')};
 let viewer=null,tileset=null,ortho=true,width=1500;
 function flyHome(){
   if(!viewer)return;
   try{
     if(ortho){viewer.camera.switchToOrthographicFrustum();viewer.camera.frustum.width=width;}
     else viewer.camera.switchToPerspectiveFrustum();
     viewer.camera.setView({destination:Cesium.Cartesian3.fromDegrees(center.lon,center.lat,1550),
       orientation:{heading:0,pitch:Cesium.Math.toRadians(-48),roll:0}});
     viewer.scene.requestRender();
   }catch(e){console.error('Camera error',e);status.textContent='Camera error: '+e.message;}
   updateScale();
 }
 function updateScale(){
   // Approximate visual ground scale; depends on tilt and aspect ratio.
   const el=document.querySelector('#scale');
   if(el)el.textContent=ortho?Math.round(width/2/50)*50+' m':'3D perspective';
 }
 function zoom(factor){
   if(!viewer)return;
   if(ortho){
     width=Math.min(5000,Math.max(140,width*factor));
     // Change only the frustum width: retain pan/zoom position.
     viewer.camera.frustum.width=width;
   }else if(factor<1)viewer.camera.zoomIn(250);else viewer.camera.zoomOut(250);
   viewer.scene.requestRender();updateScale();
 }
 ui.home.addEventListener('click',flyHome);
 ui.zoomIn.addEventListener('click',()=>zoom(1/1.5));
 ui.zoomOut.addEventListener('click',()=>zoom(1.5));
 ui.mode.addEventListener('click',()=>{ortho=!ortho;ui.mode.textContent=ortho?'3D':'Aerial';flyHome();});
 const panel=document.querySelector('#livePanel'),toggle=document.querySelector('#liveToggle');
 toggle.addEventListener('click',()=>{const closed=panel.classList.toggle('closed');toggle.textContent=closed?'＋':'×';toggle.setAttribute('aria-expanded',String(!closed));});
 async function weather(){
   const el=document.querySelector('#weather');
   try{
     const endpoint=new URL('https://api.open-meteo.com/v1/forecast');
     endpoint.searchParams.set('latitude',String(center.lat));endpoint.searchParams.set('longitude',String(center.lon));
     endpoint.searchParams.set('current','temperature_2m,cloud_cover,weather_code');endpoint.searchParams.set('temperature_unit','fahrenheit');
     const res=await fetch(endpoint,{cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);
     const data=await res.json();const c=data.current;
     el.textContent=Math.round(c.temperature_2m)+'°F · '+c.cloud_cover+'% cloud cover';
   }catch(e){el.textContent='Weather temporarily unavailable';}
 }
 async function start(){
   weather();
   try{
     const health=await fetch(backend+'/health');
     if(!health.ok)throw Error('Backend health check failed ('+health.status+')');
     const body=await health.json();
     if(!body.configured)throw Error('Cloud Run is missing the GOOGLE_MAP_TILES_API_KEY secret');
     viewer=new Cesium.Viewer('map',{imageryProvider:false,globe:false,baseLayerPicker:false,geocoder:false,
       animation:false,timeline:false,homeButton:false,sceneModePicker:false,
       navigationHelpButton:false,fullscreenButton:false,requestRenderMode:true});
     viewer.scene.globe.show=false;
     viewer.scene.skyAtmosphere.show=false;
     viewer.scene.skyBox.show=false;
     viewer.scene.backgroundColor=Cesium.Color.fromCssColorString('#edf1eb');
     flyHome();
     status.textContent='Centered on Downtown Bakersfield · Loading Google 3D tiles…';
     tileset=viewer.scene.primitives.add(new Cesium.Cesium3DTileset({
       url:backend+'/api/tiles/v1/3dtiles/root.json',showCreditsOnScreen:true,maximumScreenSpaceError:15
     }));
     await tileset.readyPromise;
     status.textContent='Live aerial Downtown Bakersfield · Google 3D tiles streaming. Drag to explore.';
     // Cesium may still need time to refine the tiles in the current view.
     tileset.tileLoad?.addEventListener(()=>viewer.scene.requestRender());
     tileset.tileFailed?.addEventListener((error)=>{console.error('Tile failed',error);status.textContent='Google 3D tile error: '+(error.message||'Request failed');});
   }catch(e){console.error(e);status.textContent='Map connection error: '+(e.message||e);}
 }
 start();
})();