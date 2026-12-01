/* Small Bako World Editor v0.1
 * Stores only original user-authored annotations, never Google's 3D tiles.
 */
(() => {
  'use strict';
  const STORAGE='small-bako-world-v1';
  const MAX=500;
  const $=id=>document.getElementById(id);
  const status=$('editorStatus'),add=$('placeObject'),name=$('objectName'),kind=$('objectKind'),list=$('objectList');
  const file=$('importWorld'),download=$('exportWorld');
  let objects=[],entities=new Map(),placing=false,handler=null,attachedViewer=null;
  const colours={landmark:'#f6c879',tree:'#73c58c',note:'#f7e1a5',block:'#e99b8f'};
  function message(value){status.textContent=value;}
  function valid(o){
    return o&&typeof o.id==='string'&&o.id.length<100&&
      typeof o.name==='string'&&o.name.length<=100&&
      ['landmark','tree','note','block'].includes(o.kind)&&
      Number.isFinite(o.lon)&&o.lon>=-180&&o.lon<=180&&
      Number.isFinite(o.lat)&&o.lat>=-90&&o.lat<=90&&
      Number.isFinite(o.height)&&Math.abs(o.height)<15000;
  }
  async function restore(){
    // Local edits override the published GitHub world, if this device has any.
    let localFound=false;
    try{
      const raw=localStorage.getItem(STORAGE);
      if(raw!==null){
        const payload=JSON.parse(raw);
        if(Array.isArray(payload?.objects)){objects=payload.objects.filter(valid).slice(0,MAX);localFound=true;}
      }
    }catch(e){message('Could not read saved browser world; trying published world instead.');}
    if(!localFound){
      try{
        const response=await fetch('./world/world.json',{cache:'no-store'});
        if(!response.ok)throw new Error('Published world file unavailable');
        const payload=await response.json();
        if(payload.format==='small-bako-world'&&payload.version===1&&Array.isArray(payload.objects))
          objects=payload.objects.filter(valid).slice(0,MAX);
        message('Loaded published Small Bako world. Add objects to customize it!');
      }catch(e){message('Using an empty world. Export a JSON backup after editing.');}
    }else message('Loaded your saved browser world. Export JSON to publish it to GitHub.');
    renderList();redraw();
  }
  function save(){
    try{
      localStorage.setItem(STORAGE,JSON.stringify({format:'small-bako-world',version:1,objects}));
      message('World saved in this browser. Export JSON for a permanent, shareable backup.');
    }catch(e){message('Browser storage failed! Export your world JSON now.');}
    renderList();
    redraw();
  }
  function entityFor(o,viewer){
    const position=Cesium.Cartesian3.fromDegrees(o.lon,o.lat,o.height+(o.kind==='block'?4:3));
    const color=Cesium.Color.fromCssColorString(colours[o.kind]);
    const entity={id:'small-bako-'+o.id,position,
      point:{pixelSize:o.kind==='tree'?12:9,color,outlineColor:Cesium.Color.WHITE,outlineWidth:2,disableDepthTestDistance:Number.POSITIVE_INFINITY},
      label:{text:o.name,font:'bold 15px sans-serif',fillColor:Cesium.Color.WHITE,
        style:Cesium.LabelStyle.FILL_AND_OUTLINE,outlineColor:Cesium.Color.BLACK,outlineWidth:3,
        pixelOffset:new Cesium.Cartesian2(0,-26),
        disableDepthTestDistance:Number.POSITIVE_INFINITY,
        distanceDisplayCondition:new Cesium.DistanceDisplayCondition(0,4000)}
    };
    if(o.kind==='block'){
      entity.box={dimensions:new Cesium.Cartesian3(9,9,8),material:color.withAlpha(.85),
        outline:true,outlineColor:Cesium.Color.WHITE};
    }
    return viewer.entities.add(entity);
  }
  function redraw(){
    const viewer=window.smallBakoViewer?.();
    if(!viewer)return;
    for(const entity of entities.values())viewer.entities.remove(entity);
    entities.clear();
    objects.forEach(o=>entities.set(o.id,entityFor(o,viewer)));
    viewer.scene.requestRender();
  }
  function renderList(){
    list.replaceChildren();
    objects.forEach(o=>{
      const line=document.createElement('div');line.className='world-item';
      const title=document.createElement('span');title.textContent=o.name+' · '+o.kind;
      const fly=document.createElement('button');fly.type='button';fly.textContent='Go';
      fly.addEventListener('click',()=>{
        const v=window.smallBakoViewer?.();if(!v)return message('Load Google 3D to fly to an object.');
        v.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(o.lon,o.lat,o.height+170),
          orientation:{heading:0,pitch:Cesium.Math.toRadians(-55),roll:0},duration:1.2});
      });
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Remove object';
      del.addEventListener('click',()=>{objects=objects.filter(x=>x.id!==o.id);save();});
      line.append(title,fly,del);list.append(line);
    });
    $('objectCount').textContent=objects.length+' saved';
  }
  function ensureHandler(){
    const viewer=window.smallBakoViewer?.();
    if(!viewer)return false;
    if(attachedViewer===viewer)return true;
    handler?.destroy();attachedViewer=viewer;
    handler=new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction(movement=>{
      if(!placing)return;
      if(objects.length>=MAX){message('500-object limit reached; export or remove objects first.');return;}
      let picked;
      try{if(viewer.scene.pickPositionSupported)picked=viewer.scene.pickPosition(movement.position);}catch(e){}
      if(!Cesium.defined(picked)){message('Could not find a 3D surface there. Zoom in and click a loaded building or street.');return;}
      const coord=Cesium.Cartographic.fromCartesian(picked);
      const o={
        id:'obj-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*1e6).toString(36),
        name:(name.value.trim()||'New place').slice(0,100),kind:kind.value,
        lon:Cesium.Math.toDegrees(coord.longitude),lat:Cesium.Math.toDegrees(coord.latitude),height:coord.height
      };
      if(!valid(o))return message('Invalid object location.');
      objects.push(o);placing=false;add.textContent='＋ Place on map';save();
    },Cesium.ScreenSpaceEventType.LEFT_CLICK);
    redraw();return true;
  }
  window.addEventListener('small-bako-viewer-ready',ensureHandler);
  add.addEventListener('click',()=>{
    if(!ensureHandler())return message('Load Google 3D first, then place your object.');
    placing=!placing;
    add.textContent=placing?'Cancel placement':'＋ Place on map';
    message(placing?'Click a visible building or street on the 3D map to place your '+kind.value+'.':'Placement cancelled.');
  });
  download.addEventListener('click',()=>{
    const data=JSON.stringify({format:'small-bako-world',version:1,objects},null,2);
    const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='small-bako-world.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    message('World JSON exported. Commit this file to GitHub when ready to publish your changes.');
  });
  file.addEventListener('change',async()=>{
    const selected=file.files?.[0];if(!selected)return;
    try{
      if(selected.size>200000)throw Error('File too large (max 200 KB)');
      const parsed=JSON.parse(await selected.text());
      if(parsed.format!=='small-bako-world'||parsed.version!==1||!Array.isArray(parsed.objects))throw Error('Not a Small Bako world v1 file');
      if(parsed.objects.length>MAX||!parsed.objects.every(valid))throw Error('File contains invalid or excessive objects');
      const seen=new Set();
      if(parsed.objects.some(o=>seen.has(o.id)||!seen.add(o.id)))throw Error('Duplicate object IDs');
      if(!confirm('Replace your current browser world with '+parsed.objects.length+' imported objects?'))return;
      objects=parsed.objects;save();
    }catch(e){message('Import failed: '+e.message);}
    finally{file.value='';}
  });
  restore();
  window.smallBakoWorldEditor={attach:ensureHandler,redraw};
})();
