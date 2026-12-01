import test from 'node:test';
import assert from 'node:assert/strict';
import {rewriteTilesJson} from './index.mjs';

test('rewrites relative child tileset and model URLs without leaking keys',()=>{
 const source={root:{children:[{content:{uri:'tiles/123.json?session=abc'}},{content:{uri:'/v1/3dtiles/d/mesh.glb?session=xyz&key=remove'}}]},asset:{copyright:'Map data ©Google'}};
 const actual=rewriteTilesJson(source);
 assert.equal(actual.root.children[0].content.uri,'/api/tiles/v1/3dtiles/tiles/123.json?session=abc');
 assert.equal(actual.root.children[1].content.uri,'/api/tiles/v1/3dtiles/d/mesh.glb?session=xyz');
 assert.equal(actual.asset.copyright,'Map data ©Google');
});
test('does not rewrite unrelated external URLs',()=>{
 const obj={content:{uri:'https://example.com/model.glb'}};rewriteTilesJson(obj);
 assert.equal(obj.content.uri,'https://example.com/model.glb');
});
