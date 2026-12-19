import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
const origin='https://speakpath.example';
const env={FAMILY_ACCESS_KEY:'a-long-family-access-code',ASSETS:{fetch:()=>new Response('app')},AI:{run:async(model,input)=>{
 assert.equal(model,'@cf/meta/llama-3.1-8b-instruct-fp8');
 assert.equal(input.stream,true);
 return new Response('data: {"response":"{\\"reply\\":\\"What did you enjoy most?\\",\\"feedback\\":\\"Good sentence.\\"}"}\n\ndata: [DONE]\n\n').body;
}}};
test('family login, protected API and streamed tutor',async()=>{
 const login=await worker.fetch(new Request(origin),env);
 assert.match(await login.text(),/family access code/);
 const denied=await worker.fetch(new Request(origin+'/api/config'),env);assert.equal(denied.status,401);
 const auth=await worker.fetch(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({code:env.FAMILY_ACCESS_KEY})}),env);
 assert.equal(auth.status,303);
 const cookie=auth.headers.get('Set-Cookie').split(';')[0];
 const chat=await worker.fetch(new Request(origin+'/api/chat',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({level:'Beginner',topic:'Travel',messages:[{role:'user',content:'I visited Delhi.'}]})}),env);
 assert.equal(chat.status,200);
 const lines=(await chat.text()).trim().split('\n').map(JSON.parse);
 assert.equal(lines.at(-1).done,true);
 assert.equal(JSON.parse(lines[0].part).reply,'What did you enjoy most?');
 const cross=await worker.fetch(new Request(origin+'/api/chat',{method:'POST',headers:{Origin:'https://other.example',Cookie:cookie}}),env);assert.equal(cross.status,403);
});
test('missing secret fails closed',async()=>{
 assert.equal((await worker.fetch(new Request(origin),{})).status,503);
});
test('natural speech requires login and validates text',async()=>{
 const denied=await worker.fetch(new Request(origin+'/api/speech',{method:'POST',headers:{Origin:origin},body:'{}'}),env);
 assert.equal(denied.status,401);
 const auth=await worker.fetch(new Request(origin+'/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({code:env.FAMILY_ACCESS_KEY})}),env);
 const cookie=auth.headers.get('Set-Cookie').split(';')[0];
 const speechEnv={...env,AI:{run:async(model,params)=>{
  assert.equal(model,'@cf/deepgram/aura-2-en');assert.equal(params.speaker,'asteria');
  return new Response(new Uint8Array([1,2,3])).body;
 }}};
 const req=text=>new Request(origin+'/api/speech',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({text,speaker:'asteria'})});
 const audio=await worker.fetch(req('Hello there.'),speechEnv);
 assert.equal(audio.headers.get('Content-Type'),'audio/mpeg');assert.equal((await audio.arrayBuffer()).byteLength,3);
 assert.equal((await worker.fetch(req('x'.repeat(501)),speechEnv)).status,400);
});
