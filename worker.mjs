// Cloudflare Workers Free + Workers AI. Keep the account on the Free plan.
const MODEL='@cf/meta/llama-3.1-8b-instruct-fp8';
const enc=new TextEncoder();
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
async function keyFor(secret){return crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function token(secret,expiry){return hex(await crypto.subtle.sign('HMAC',await keyFor(secret),enc.encode(expiry)))}
async function valid(request,secret){
 const cookie=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('sp_session='))?.slice(11)||'';
 const [expiry,sig]=cookie.split('.');
 if(!expiry||!sig||!/^\d+$/.test(expiry)||!/^[0-9a-f]{64}$/.test(sig)||Number(expiry)<Date.now())return false;
 const bytes=Uint8Array.from(sig.match(/../g),x=>parseInt(x,16));
 return crypto.subtle.verify('HMAC',await keyFor(secret),bytes,enc.encode(expiry));
}
async function matches(a,b){
 const x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a)));
 const y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));
 let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
function login(error=''){
 return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SpeakPath</title><body style="font-family:system-ui;background:#f4f5ef;color:#183b32;padding:24px"><main style="max-width:380px;margin:12vh auto;background:white;padding:24px;border-radius:22px"><h1>SpeakPath</h1><p>Enter your family access code.</p><form method="post" action="/login"><input name="code" type="password" required autocomplete="current-password" style="width:90%;padding:12px;border:1px solid #bccbb7;border-radius:10px"><button style="margin-top:12px;background:#c7ed89;border:0;border-radius:10px;padding:12px 20px">Continue</button></form><p>'+error+'</p></main></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}});
}
function streamReply(stream){
 const decoder=new TextDecoder();
 let buffer='',finished=false;
 return stream.pipeThrough(new TransformStream({
  transform(chunk,controller){
   buffer+=decoder.decode(chunk,{stream:true});let i;
   while((i=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);
    if(!line.startsWith('data:'))continue;
    const data=line.slice(5).trim();
    if(data==='[DONE]'){finished=true;continue}
    try{const event=JSON.parse(data);if(event.error){controller.enqueue(enc.encode('{"error":"AI unavailable"}\n'));continue}if(typeof event.response==='string')controller.enqueue(enc.encode(JSON.stringify({part:event.response})+'\n'));if(event.done)finished=true}catch{}
   }
  },
  flush(controller){controller.enqueue(enc.encode(JSON.stringify(finished?{done:true}:{error:'Incomplete response'})+'\n'))}
 }));
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),secret=env.FAMILY_ACCESS_KEY||'';
  if(secret.length<16)return new Response('Setup required. Configure a family access code of at least 16 characters.',{status:503});
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return json({error:'Origin rejected'},403);
  if(url.pathname==='/login'&&request.method==='POST'){
   if(Number(request.headers.get('Content-Length')||0)>1024)return json({error:'Too large'},413);
   const form=await request.formData();
   if(!await matches(String(form.get('code')||'').slice(0,256),secret))return login('Incorrect access code.');
   const expiry=String(Date.now()+30*86400000);
   return new Response(null,{status:303,headers:{'Location':'/','Cache-Control':'no-store','Set-Cookie':'sp_session='+expiry+'.'+await token(secret,expiry)+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000'}});
  }
  if(!await valid(request,secret)){
   if(url.pathname.startsWith('/api/'))return json({error:'Sign in required'},401);
   return login();
  }
  if(url.pathname==='/api/config'&&request.method==='GET')return json({configured:true,provider:'Cloudflare Workers AI'});
  if(url.pathname==='/api/speech'&&request.method==='POST'){
   try{
    const raw=await request.text();if(raw.length>2000)return json({error:'Too large'},413);
    const input=JSON.parse(raw);
    if(typeof input.text!=='string'||!input.text.trim()||input.text.length>500)return json({error:'Invalid text'},400);
    const speaker=['asteria','luna','apollo'].includes(input.speaker)?input.speaker:'asteria';
    const audio=await env.AI.run('@cf/deepgram/aura-2-en',{text:input.text.trim(),speaker,encoding:'mp3'});
    if(!(audio instanceof ReadableStream))throw Error('Invalid audio');
    return new Response(audio,{headers:{'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   }catch(e){return json({error:'Natural voice unavailable or free quota reached'},String(e).includes('429')?429:503)}
  }
  if(url.pathname==='/api/chat'&&request.method==='POST'){
   try{
    const raw=await request.text();if(raw.length>16000)return json({error:'Too large'},413);
    const input=JSON.parse(raw);
    if(!Array.isArray(input.messages)||!input.messages.length||input.messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>2200))return json({error:'Invalid messages'},400);
    const level=['Beginner','Intermediate','Advanced'].includes(input.level)?input.level:'Beginner';
    const topic=String(input.topic||'Everyday conversation').slice(0,100);
    const system={role:'system',content:'You are a warm English conversation partner. Level: '+level+'. Topic: '+topic+'. Respond to specific details in the latest user message. Vary questions and avoid repeating earlier questions. Return only a JSON object with keys "reply" (1-2 short natural sentences ending with a follow-up question) and "feedback" (one gentle accurate correction or brief encouragement). No markdown.'};
    const stream=await env.AI.run(MODEL,{messages:[system,...input.messages.slice(-8)],stream:true,max_tokens:180,temperature:0.7});
    return new Response(streamReply(stream),{headers:{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'}});
   }catch(e){return json({error:'AI unavailable or free quota reached'},String(e).includes('429')?429:503)}
  }
  if(url.pathname.startsWith('/api/'))return json({error:'Not found'},404);
  return env.ASSETS.fetch(request);
 }
};
