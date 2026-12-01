/* Pure geometry/selection checks: never associate unrelated occupants with buildings. */
const assert=require('node:assert/strict');
const art=require('../storefront-art.js');
const source={osm_type:'way',osm_id:59480517,source:'osm',lat:35.375596,lon:-119.0214738,name:'Padre Hotel',category:'lodging'};
const unrelated={...source,osm_id:123456,name:'Unrelated Shop',category:'shops'};
const world={cx:-210,cz:-166,points:[{x:-220,z:-175},{x:-200,z:-175},{x:-200,z:-155},{x:-220,z:-155}],h:24,id:59480517,name:'The Padre Hotel'};
assert.equal(art.normalizeName('The Padre Hotel'),art.normalizeName('Padre Hotel'));
assert.equal(art.buildingMatch(source,[world]),world,'OSM way must match its actual footprint ID');
assert.equal(art.buildingMatch(unrelated,[world]),null,'Nearby unrelated business must NOT be assigned the building');
const p={source:'overture',category:'food',confidence:.955,name:'Real mapped cafe'};
assert.equal(art.signEligible(p,2),false,'Overture listing below 0.97 must not get distant-zoom sign');
assert.equal(art.signEligible(p,2.9),true,'Closer zoom accepts 0.95 threshold');
assert.equal(art.signEligible({...p,confidence:.5},4),false,'Do not illustrate low-confidence listings');
assert.equal(art.signEligible({...p,category:'civic'},4),false,'Civic facilities are not storefronts');
const view={ready:true,zoom:2.65,buildings:[world],project:(x,z,h)=>({x:620+x*.2,y:480+z*.12-h*.7})};
const pins=[{x:573,y:460,place:source},{x:660,y:465,place:unrelated}];
const signs=art.layout(pins,view,{width:1280,height:840},{selected:p=>p.name==='Padre Hotel'});
assert.ok(signs.length>=1,'Artwork must appear near a named map point');
const padre=signs.find(s=>s.place.name==='Padre Hotel');
assert.ok(padre&&padre.building?.id===59480517,'Padre sign should anchor to its named OSM building');
assert.equal(art.hitTest(signs,padre.box.x+10,padre.box.y+10).name,'Padre Hotel');
assert.equal(art.hitTest(signs,2,2),null);
for(let a=0;a<signs.length;a++)for(let b=a+1;b<signs.length;b++){
 const p=signs[a].box,q=signs[b].box;
 assert.ok(p.x+p.w+8<q.x||q.x+q.w+8<p.x||p.y+p.h+8<q.y||q.y+q.h+8<p.y,'Illustrations must not overlap');
}
console.log('PASS: grounded building match, safe Overture threshold, place artwork selection and sign hit testing');
