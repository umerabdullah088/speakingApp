// Local interface preview. Hosted AI runs in worker.mjs.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/')){
  res.writeHead(url.pathname==='/api/config'?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
  return res.end(JSON.stringify(url.pathname==='/api/config'?{configured:false,provider:'Cloudflare Workers AI'}:{error:'Deploy the Worker to enable online AI'}));
 }
 try{
  if(!['GET','HEAD'].includes(req.method))throw Error();
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep))throw Error();
  const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404);res.end('Not found')}
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Preview at http://localhost:'+(process.env.PORT||3000)));
