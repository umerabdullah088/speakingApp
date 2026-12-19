import http from 'node:http';
import {createHmac,createHash,timingSafeEqual,randomBytes} from 'node:crypto';

const levels=['Beginner','Intermediate','Advanced'];
const speakers=['asteria','luna','apollo'];
const hash=s=>createHash('sha256').update(s).digest();
const equal=(a,b)=>timingSafeEqual(hash(a),hash(b));
const send=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body))};
async function bodyOf(req,max=16000){
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>max)throw Object.assign(Error('Request too large'),{status:413})}
 try{return JSON.parse(body)}catch{throw Object.assign(Error('Invalid JSON'),{status:400})}
}
export function createApp(env=process.env,fetcher=fetch){
 const access=env.FAMILY_ACCESS_KEY||'', account=env.CF_ACCOUNT_ID||'', token=env.CF_AI_TOKEN||'';
 const sessionSecret=env.SESSION_SECRET||access;
 const limits=new Map();
 function limited(key,max,ms){
  const now=Date.now();let r=limits.get(key);
  if(!r||r.until<now){r={count:0,until:now+ms};limits.set(key,r)}
  if(limits.size>5000)for(const [k,v] of limits)if(v.until<now)limits.delete(k);
  return ++r.count>max;
 }
 const sign=s=>createHmac('sha256',sessionSecret).update(s).digest('base64url');
 function authenticate(req){
  const value=(req.headers.authorization||'').replace(/^Bearer /,'');
  const [payload,sig]=value.split('.');
  if(!payload||!sig||!equal(sig,sign(payload)))return null;
  try{const data=JSON.parse(Buffer.from(payload,'base64url').toString());return data.exp>Date.now()?data:null}catch{return null}
 }
 async function ai(model,input){
  if(!account||!token)throw Object.assign(Error('AI is not configured'),{status:503});
  const r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account)+'/ai/run/'+model,{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(25000)
  });
  if(!r.ok)throw Object.assign(Error('AI unavailable or quota reached'),{status:r.status===429?429:503});
  return r;
 }
 return http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   if(url.pathname==='/health'&&req.method==='GET')return send(res,200,{ok:true,configured:access.length>=16&&Boolean(account&&token)});
   if(req.method!=='POST')return send(res,404,{error:'Not found'});
   if(access.length<16)return send(res,503,{error:'Server setup required'});
   if(url.pathname==='/v1/login'){
    const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim();
    if(limited('login:'+ip,15,60000))return send(res,429,{error:'Please try again later'});
    const input=await bodyOf(req,1024);
    if(typeof input.code!=='string'||!equal(input.code,access))return send(res,401,{error:'Incorrect access code'});
    const payload=Buffer.from(JSON.stringify({id:randomBytes(16).toString('hex'),exp:Date.now()+30*86400000})).toString('base64url');
    return send(res,200,{token:payload+'.'+sign(payload)});
   }
   const user=authenticate(req);
   if(!user)return send(res,401,{error:'Sign in again'});
   if(limited('api:'+user.id,90,60000))return send(res,429,{error:'Please slow down'});
   if(url.pathname==='/v1/chat'){
    const input=await bodyOf(req);
    const level=levels.includes(input.level)?input.level:'Beginner';
    const topic=String(input.topic||'Everyday life').slice(0,100);
    if(!Array.isArray(input.messages)||!input.messages.length||input.messages.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>2000))return send(res,400,{error:'Invalid conversation'});
    const system={role:'system',content:'You are a friendly human-like English conversation partner. Learner level: '+level+'. Topic: '+topic+'. Respond to what they actually said. Be curious, casual and warm. Use contractions and varied sentence lengths. Avoid canned praise, repeated questions and formal textbook language. Keep the reply under 45 words, usually one or two sentences with one relevant follow-up question. Return only JSON with "reply" and "feedback". Feedback is a brief helpful correction if needed, otherwise empty. Never invent errors.'};
    const r=await ai('@cf/meta/llama-3.1-8b-instruct-fp8',{messages:[system,...input.messages.slice(-8)],max_tokens:180,temperature:0.75});
    const data=await r.json();let raw=data.result?.response;
    if(typeof raw!=='string')throw Object.assign(Error('Invalid AI response'),{status:503});
    let answer;try{answer=JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g,''))}catch{answer={reply:raw,feedback:''}}
    if(typeof answer.reply!=='string'||!answer.reply.trim())throw Object.assign(Error('Invalid AI response'),{status:503});
    return send(res,200,{reply:answer.reply.slice(0,500),feedback:typeof answer.feedback==='string'?answer.feedback.slice(0,300):''});
   }
   if(url.pathname==='/v1/speech'){
    const input=await bodyOf(req,2200);
    if(typeof input.text!=='string'||!input.text.trim()||input.text.length>500)return send(res,400,{error:'Invalid text'});
    const speaker=speakers.includes(input.speaker)?input.speaker:'asteria';
    const r=await ai('@cf/deepgram/aura-2-en',{text:input.text.trim(),speaker,encoding:'mp3'});
    if(!r.headers.get('content-type')?.startsWith('audio/'))throw Object.assign(Error('Invalid audio response'),{status:503});
    const bytes=Buffer.from(await r.arrayBuffer());
    res.writeHead(200,{'Content-Type':'audio/mpeg','Cache-Control':'no-store'});return res.end(bytes);
   }
   return send(res,404,{error:'Not found'});
  }catch(e){if(!res.headersSent)return send(res,e.status||503,{error:e.status?e.message:'Service unavailable'});res.end()}
 });
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 createApp().listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('SpeakPath API listening'));
}
