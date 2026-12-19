import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from './server.mjs';
test('login and protected AI endpoints',async()=>{
 const env={FAMILY_ACCESS_KEY:'a-long-test-family-code',CF_ACCOUNT_ID:'test',CF_AI_TOKEN:'test',SESSION_SECRET:'test-secret'};
 const mock=async(url,options)=>url.includes('aura-2-en')
  ?new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/mpeg'}})
  :Response.json({result:{response:JSON.stringify({reply:'That sounds fun. What happened next?',feedback:''})}});
 const server=createApp(env,mock);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const post=(path,data,token)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});
 try{
  assert.equal((await post('/v1/chat',{})).status,401);
  assert.equal((await post('/v1/login',{code:'wrong'})).status,401);
  const {token}=await (await post('/v1/login',{code:env.FAMILY_ACCESS_KEY})).json();
  const chat=await post('/v1/chat',{level:'Beginner',topic:'Travel',messages:[{role:'user',content:'I visited Delhi.'}]},token);
  assert.equal(chat.status,200);assert.match((await chat.json()).reply,/What happened/);
  const audio=await post('/v1/speech',{text:'Hello!',speaker:'asteria'},token);
  assert.equal(audio.headers.get('content-type'),'audio/mpeg');assert.equal((await audio.arrayBuffer()).byteLength,3);
 }finally{server.close()}
});
