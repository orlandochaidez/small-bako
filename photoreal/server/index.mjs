import http from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const port=Number(process.env.PORT||8080);
const apiKey=process.env.GOOGLE_MAP_TILES_API_KEY||'';
const allowedOrigins=(process.env.ALLOWED_ORIGINS||'https://orlandochaidez.github.io,https://orlandochaidez.com,https://www.orlandochaidez.com').split(',').map(x=>x.trim()).filter(Boolean);
const maxPerMinute=Math.min(300,Math.max(30,Number(process.env.REQUESTS_PER_MINUTE||120)));
const upstream='https://tile.googleapis.com';
const hits=new Map();

export function rewriteTilesJson(data){
  function visit(obj){
    if(!obj||typeof obj!=='object')return;
    if(Array.isArray(obj)){obj.forEach(visit);return;}
    for(const [key,value] of Object.entries(obj)){
      if((key==='uri'||key==='url')&&typeof value==='string'){
        try{
          const resolved=new URL(value,upstream+'/v1/3dtiles/root.json');
          if(resolved.origin===upstream&&resolved.pathname.startsWith('/v1/3dtiles/')){
            resolved.searchParams.delete('key');
            obj[key]='/api/tiles'+resolved.pathname+resolved.search;
          }
        }catch{}
      }else if(value&&typeof value==='object')visit(value);
    }
  }
  visit(data);return data;
}
function allowOrigin(req,res){
 const origin=req.headers.origin;
 if(!origin)return true;
 if(!allowedOrigins.includes(origin))return false;
 res.setHeader('Access-Control-Allow-Origin',origin);
 res.setHeader('Vary','Origin');
 res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Accept, Content-Type');
 return true;
}
function limit(req,res){
 const key=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'unknown').toString().split(',')[0].trim().slice(0,100);
 const now=Date.now();
 if(hits.size>5000)for(const [k,v] of hits)if(v.expires<now)hits.delete(k);
 let entry=hits.get(key);
 if(!entry||entry.expires<now){entry={count:0,expires:now+60000};hits.set(key,entry);}
 entry.count++;
 if(entry.count>maxPerMinute){res.writeHead(429,{'Content-Type':'application/json','Retry-After':'60'});res.end('{"error":"Rate limit reached"}');return false;}
 return true;
}
export async function handleRequest(req,res){
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(!allowOrigin(req,res)){res.writeHead(403);res.end('Origin not allowed');return;}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.method!=='GET'){res.writeHead(405);res.end('GET only');return;}
 const url=new URL(req.url||'/', 'http://localhost');
 if(url.pathname==='/health'){
   res.writeHead(200,{'Content-Type':'application/json'});
   res.end(JSON.stringify({ok:true,configured:!!apiKey}));return;
 }
 if(!url.pathname.startsWith('/api/tiles/v1/3dtiles/')){res.writeHead(404);res.end('Not found');return;}
 if(!apiKey){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"Tile service not configured"}');return;}
 if(!limit(req,res))return;
 // Fixed allowlisted host and tiles-only path; never forward arbitrary URLs.
 const google=new URL(upstream+url.pathname.replace(/^\/api\/tiles/,''));
 for(const [key,value] of url.searchParams){
   if(key!=='key')google.searchParams.append(key,value);
 }
 google.searchParams.set('key',apiKey);
 let response;
 try{
   response=await fetch(google,{headers:{'Accept':req.headers.accept||'*/*'},signal:AbortSignal.timeout(25000),redirect:'error'});
 }catch(err){
   console.error('3D tile upstream request failed:',err.message);
   res.writeHead(502,{'Content-Type':'application/json'});res.end('{"error":"Upstream tile request failed"}');return;
 }
 const type=response.headers.get('content-type')||'application/octet-stream';
 const isJson=type.includes('json')||url.pathname.endsWith('.json');
 if(!response.ok){
   console.warn('3D tile upstream HTTP',response.status);
   res.writeHead(response.status,{'Content-Type':'application/json'});
   res.end(JSON.stringify({error:'Tile provider rejected request',status:response.status}));return;
 }
 if(isJson){
   try{
     const data=rewriteTilesJson(await response.json());
     res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
     res.end(JSON.stringify(data));
   }catch(err){console.error('Tile JSON error:',err.message);res.writeHead(502);res.end('Invalid tile metadata');}
   return;
 }
 // Stream binary meshes; do not cache/store tile content.
 res.writeHead(200,{'Content-Type':type});
 try{await pipeline(Readable.fromWeb(response.body),res);}catch(err){console.warn('Tile stream interrupted:',err.message);}
}
if(process.env.NODE_ENV!=='test'){
 http.createServer((req,res)=>{handleRequest(req,res).catch(e=>{console.error(e);if(!res.headersSent)res.writeHead(500);res.end();});}).listen(port,'0.0.0.0',()=>console.log('Small Bako tile proxy listening on',port));
}
