/* RETIRED PAID GOOGLE TILE PROXY.
 *
 * SAFE BY DEFAULT: the old public Cloud Run service MUST be deleted or
 * redeployed; changing source on GitHub does not change an existing deployment.
 * This code serves no upstream requests and uses no Google API key.
 */
import http from 'node:http';

export function rewriteTilesJson(value){ return value; }
export async function handleRequest(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Access-Control-Allow-Origin','none');
 res.writeHead(410,{'Content-Type':'application/json'});
 res.end(JSON.stringify({error:'Small Bako paid Google 3D tile service permanently retired'}));
}
if(process.env.NODE_ENV!=='test'){
 const port=Number(process.env.PORT||8080);
 http.createServer((req,res)=>{handleRequest(req,res).catch(e=>{
  console.error('Retired service error',e);
  if(!res.headersSent)res.writeHead(500);
  res.end();
 });}).listen(port,'0.0.0.0',()=>console.log('Retired Small Bako tile service running without API key'));
}
