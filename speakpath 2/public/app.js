const paths={
 chat:'<path d="M4 5h16v12H9l-5 4z"/><path d="M8 9h8M8 13h5"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/>',
 home:'<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
 book:'<path d="M12 6c-4-3-8-2-10-1v14c4-2 7-1 10 1 3-2 6-3 10-1V5c-2-1-6-2-10 1zm0 0v14"/>',
 chart:'<path d="M4 20h17M7 16v-5m5 5V6m5 10V3"/>',
 settings:'<circle cx="12" cy="12" r="4"/><path d="m9 3 1-1h4l1 3 3 1 2 3-2 3 1 3-2 3-3-1-3 3-3-2-1-3-3-2 1-4 3-2z"/>',
 coffee:'<path d="M3 8h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zm14 1h2a3 3 0 0 1 0 6h-2M7 2v3m5-3v3"/>',
 brief:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m1-15a3 3 0 0 1 0 6m2 3a6 6 0 0 1 3 6"/>',
 plane:'<path d="m2 13 20-9-8 18-3-8zM11 14 22 4"/>',
 bulb:'<path d="M8 17c0-4-4-4-4-9a8 8 0 0 1 16 0c0 5-4 5-4 9zm1 4h6"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 back:'<path d="M20 12H4m6-6-6 6 6 6"/>',
 volume:'<path d="M3 9h4l5-5v16l-5-5H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>'
};
const icon=n=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(paths[n]||paths.chat)+'</svg>';
const topics={
 Beginner:[['Daily routines','Describe your typical day.','coffee','What time do you usually wake up, and what do you do first?'],['Food & cooking','Talk about your favourite meals.','book','What is your favourite food, and why do you like it?'],['Family & friends','Introduce people you know.','users','Tell me about someone in your family.'],['Travel basics','Practise asking for directions.','plane','Imagine you are at a train station. Where would you like to go?']],
 Intermediate:[['Job interviews','Practise clear interview answers.','brief','Tell me about yourself and your main strengths.'],['Travel stories','Describe an experience.','plane','Tell me about a memorable trip you have taken.'],['Workplace conversations','Handle everyday work situations.','users','How would you ask a colleague for help with a task?'],['Technology today','Share an opinion.','globe','How has technology changed your daily life?']],
 Advanced:[['Debate & opinions','Support a position with evidence.','chat','Should cities prioritise public transport over private cars? Why?'],['Leadership','Discuss complex decisions.','brief','How should a leader handle disagreement within a team?'],['Ethics of AI','Explore competing perspectives.','bulb','What responsibilities should companies have when developing AI?'],['Global issues','Discuss causes and solutions.','globe','What are practical ways communities can respond to climate change?']]
};
const levels=Object.keys(topics);
paths.check='<path d="m3 12 4 4 9-9m-4 9 9-9"/>';
paths.download='<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>';
paths.send='<path d="m3 3 19 9-19 9 4-9zm4 9h15"/>';
paths.phone='<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let profiles=read('sp-profiles',[]), active=read('sp-active','default'), settings=read('sp-settings-v2',{...read('sp-settings',{name:'',voice:true}),ai:true,naturalVoice:read('sp-settings-v2',{}).naturalVoice??true,speaker:read('sp-settings-v2',{}).speaker||'asteria'});
let configured=null;
let speechRequest=null,player=null,speechVersion=0;
const audioCache=new Map();
let all=read('sp-history',[]), level='Beginner', page='home', session=null, recognition=null, pending=null, installPrompt=null;
const app=document.querySelector('#app');
const stamp=()=>new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
const currentHistory=()=>all.filter(h=>(h.profile||'default')===active);
const name=()=>settings.name||profiles.find(p=>p.id===active)?.name||'';
const btn=(p,i,t)=>'<button data-go="'+p+'" class="'+(page===p?'active':'')+'">'+icon(i)+'<span>'+t+'</span></button>';
function header(){return '<header class="top"><div class="brand"><span class="logo">'+icon('chat')+'</span>SpeakPath</div><button class="avatar" data-go="settings" aria-label="Profiles and settings">'+(name()?esc(name()[0].toUpperCase()):icon('settings'))+'</button></header>'}
function nav(){return '<nav class="nav" aria-label="Main navigation">'+btn('home','home','Home')+btn('topics','book','Topics')+btn('progress','chart','Progress')+btn('settings','settings','Settings')+'</nav>'}
function topicsUI(){return '<section class="section"><div class="section-head"><h2>Explore topics</h2></div><div class="levels">'+levels.map(l=>'<button class="pill '+(l===level?'active':'')+'" data-level="'+l+'">'+l+'</button>').join('')+'</div><div class="grid">'+topics[level].map(([t,d,i],n)=>'<button class="card" data-topic="'+n+'"><span class="tile-icon">'+icon(i)+'</span><h3>'+t+'</h3><p class="muted">'+d+'</p></button>').join('')+'</div><button class="custom" data-go="custom"><span class="tile-icon">'+icon('plus')+'</span><span class="grow"><b>Your own topic</b><small>Start a conversation about anything</small></span>'+icon('arrow')+'</button></section>'}
function home(){return '<section class="hero"><div><div class="eyebrow">Your English tutor</div><h1>'+(name()?'Hello, '+esc(name()):'Speak with confidence')+'</h1><p>Choose a topic. Have a conversation.</p><button class="primary" data-start>'+icon('mic')+' Start practice</button></div><div class="hero-art" aria-hidden="true"><div class="art-bubble">'+icon('chat')+'</div><span class="art-spark">✦</span></div></section>'+topicsUI()+'<button class="install-card" data-install>'+icon('download')+' Install SpeakPath '+icon('arrow')+'</button>'}
function bubble(m){const user=m.role==='user';return '<div class="message '+(user?'outgoing':'incoming')+'">'+(!user?'<span class="chat-avatar">'+icon('spark')+'</span>':'')+'<div class="message-body"><div class="bubble">'+esc(m.text)+'<span class="time">'+esc(m.time||'')+(user?' '+icon('check'):'')+'</span></div>'+(m.feedback?'<div class="feedback">'+icon('bulb')+'<span>'+esc(m.feedback)+'</span></div>':'')+'</div></div>'}
function practice(){return '<button class="back" data-end>'+icon('back')+' Finish practice</button><section class="conversation"><div class="chat-head"><span class="chat-avatar">'+icon('spark')+'</span><div class="grow"><h2>'+esc(session.name)+'</h2><span class="muted">English tutor · '+session.level+'</span></div><button class="round" data-speak aria-label="Read tutor reply">'+icon('volume')+'</button></div><div class="chat" id="chat" aria-live="polite">'+session.messages.map(bubble).join('')+(pending===session?'<div class="message incoming" id="typing"><span class="chat-avatar">'+icon('spark')+'</span><div class="typing" aria-label="Tutor is typing"><i></i><i></i><i></i></div></div>':'')+'</div><form id="compose" class="compose"><button type="button" class="mic" data-mic aria-label="Speak">'+icon('mic')+'</button><input class="field grow" id="answer" placeholder="Message your tutor…" maxlength="2000" autocomplete="off" required><button class="send" aria-label="Send message">'+icon('send')+'</button></form><p id="status" class="notice" role="status">Tap the microphone or type a message. '+(settings.ai?(configured===true?'Online AI is enabled.':configured===false?'Guided mode · AI key not configured.':'Online AI requires a connection.'):'Guided practice.')+'</p></section>'}
function custom(){return '<button class="back" data-go="home">'+icon('back')+' Back</button><div class="panel"><h2>Your own topic</h2><form id="custom-form"><label for="topic-name">Topic</label><input class="field" id="topic-name" maxlength="100" required placeholder="e.g. My first job"><label for="custom-level">Difficulty</label><select class="field" id="custom-level">'+levels.map(l=>'<option '+(l===level?'selected':'')+'>'+l+'</option>').join('')+'</select><p><button class="primary">Start conversation '+icon('arrow')+'</button></p></form></div>'}
function progress(){let h=currentHistory();return '<h2>Your progress</h2><div class="stats section"><div class="stat"><strong>'+h.length+'</strong>Sessions</div><div class="stat"><strong>'+h.reduce((a,b)=>a+b.turns,0)+'</strong>Answers</div></div><div class="panel"><h3>Recent practice</h3>'+(h.length?h.map(x=>'<p><b>'+esc(x.name)+'</b><br><span class="muted">'+esc(x.level)+' · '+x.turns+' answers · '+new Date(x.date).toLocaleDateString()+'</span></p>').join(''):'<p class="muted">Finish a session to see it here.</p>')+'</div>'}
function preferences(){return '<h2>Settings</h2><div class="panel"><h3>Family profiles</h3><label for="profile">Current profile</label><select class="field" id="profile"><option value="default" '+(active==='default'?'selected':'')+'>Main profile</option>'+profiles.map(p=>'<option value="'+esc(p.id)+'" '+(active===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select><form id="add-profile"><label for="new-profile">Add family member</label><div class="row"><input class="field grow" id="new-profile" maxlength="35" required placeholder="Name"><button class="secondary">Add</button></div></form><form id="settings-form"><label for="name">Your name</label><input class="field" id="name" maxlength="35" value="'+esc(name())+'"><label><input id="voice" type="checkbox" '+(settings.voice?'checked':'')+'> Read tutor replies aloud</label><label><input id="natural" type="checkbox" '+(settings.naturalVoice!==false?'checked':'')+'> Use natural online voice</label><label for="speaker">Tutor voice</label><select class="field" id="speaker">'+[['asteria','Asteria'],['luna','Luna'],['apollo','Apollo']].map(([id,label])=>'<option value="'+id+'" '+((settings.speaker||'asteria')===id?'selected':'')+'>'+label+'</option>').join('')+'</select><p class="notice">Natural speech uses the shared Cloudflare AI allowance. Device voice is used when online speech is unavailable.</p><label><input id="ai" type="checkbox" '+(settings.ai?'checked':'')+'> Use online AI tutor when available</label><p class="notice">When online AI is enabled, conversation text is sent to Cloudflare Workers AI. Speech recognition may use your device’s speech service.</p><p><button class="primary">Save settings</button></p><p id="saved" role="status"></p></form></div><button class="install-card" data-install>'+icon('download')+' Install SpeakPath</button>'}
function render(){let body=page==='home'?home():page==='topics'?'<h2>Choose a topic</h2>'+topicsUI():page==='practice'?practice():page==='progress'?progress():page==='settings'?preferences():custom();app.innerHTML='<main class="shell">'+header()+body+'</main>'+nav();bind();if(page==='practice')scrollChat()}
function scrollChat(){let c=document.querySelector('#chat');if(c)c.scrollTop=c.scrollHeight}
function stop(){
 speechVersion++;speechRequest?.abort();speechRequest=null;
 if(player){player.pause();player=null}
 if(recognition){try{recognition.abort()}catch{}recognition=null}
 if('speechSynthesis'in window)speechSynthesis.cancel();
}
function deviceSpeak(t){
 if(!('speechSynthesis'in window))return;
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-US';u.rate=0.94;
 const voices=speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
 const preferred=voices.find(v=>/natural|enhanced|premium|samantha|ava|jenny|aria/i.test(v.name))||voices.find(v=>v.lang==='en-US');
 if(preferred)u.voice=preferred;speechSynthesis.speak(u);
}
async function speak(t,force=false){
 if(!settings.voice&&!force)return;
 if(!t)return;
 const version=++speechVersion;speechRequest?.abort();
 if(player){player.pause();player=null}
 if('speechSynthesis'in window)speechSynthesis.cancel();
 if(settings.naturalVoice===false||!navigator.onLine||t.length>500){deviceSpeak(t);return}
 const speaker=settings.speaker||'asteria',key=speaker+'|'+t;
 try{
  let blob=audioCache.get(key);
  if(!blob){
   speechRequest=new AbortController();
   const response=await fetch('/api/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t,speaker}),signal:speechRequest.signal});
   if(!response.ok||!response.headers.get('Content-Type')?.startsWith('audio/'))throw Error('voice unavailable');
   blob=await response.blob();if(!blob.size)throw Error('empty audio');
   if(audioCache.size>=12)audioCache.delete(audioCache.keys().next().value);
   audioCache.set(key,blob);
  }
  if(version!==speechVersion)return;
  const url=URL.createObjectURL(blob),audio=new Audio(url);player=audio;
  const cleanup=()=>{URL.revokeObjectURL(url);if(player===audio)player=null};
  audio.onended=cleanup;audio.onerror=cleanup;audio.onpause=cleanup;
  try{await audio.play()}catch{cleanup();if(version===speechVersion){const status=document.querySelector('#status');if(status)status.textContent='Tap the speaker button to play the tutor reply.'}}
 }catch{if(version===speechVersion)deviceSpeak(t)}
}
function finish(){stop();if(session?.turns){all.unshift({profile:active,name:session.name,level:session.level,turns:session.turns,date:new Date().toISOString()});save('sp-history',all)}session=null;pending=null}
function go(p){if(page==='practice')finish();else stop();page=p;render()}
function start(n,l,q){stop();session={name:n,level:l,turns:0,messages:[{role:'assistant',text:q||'Let’s talk about '+n+'. What would you like to share?',time:stamp()}]};page='practice';render();speak(session.messages[0].text)}
function guided(t,s){let feedback='';if(/\bi\b/.test(t))feedback='Remember to capitalise “I”.';else if(/\b(he|she) go\b/i.test(t))feedback='Use “he goes” or “she goes”.';else if(/\bi am agree\b/i.test(t))feedback='Say “I agree”.';else if(!/[.!?]$/.test(t))feedback='Try adding punctuation at the end.';else feedback='Try adding a reason or example.';let prompts=['Could you give me an example?','What do you like most about it, and why?','How would you explain that to a friend?','What would you like to try next?'];
 if(/\b(because|since)\b/i.test(t))prompts=['Has that always been important to you?','Can you tell me about a time when you felt that way?'];
 else if(/\b(usually|every day|always)\b/i.test(t))prompts=['Does your routine change on weekends?','What happens when your routine changes?'];
 else if(/\b(went|visited|travelled|traveled|yesterday)\b/i.test(t))prompts=['What happened next?','What was the most memorable part?'];
 else if(/\b(think|believe|agree|should)\b/i.test(t))prompts=['What is the strongest reason for your opinion?','What might someone with a different opinion say?'];
 else if(/\b(family|mother|father|sister|brother|friend)\b/i.test(t))prompts=['What do you enjoy doing together?','What do you admire about that person?'];
 return {text:prompts[(s.turns-1)%prompts.length],feedback}}
async function send(t){
 if(!session||pending===session||!t.trim())return;
 const s=session;s.messages.push({role:'user',text:t.trim(),time:stamp()});s.turns++;pending=s;render();
 const controller=new AbortController();let timer=setTimeout(()=>controller.abort(),18000);let reply;
 try{
  if(!settings.ai)throw Error('guided');
  const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:s.name,level:s.level,messages:s.messages.slice(-8).map(m=>({role:m.role,content:m.text}))}),signal:controller.signal});
  if(!r.ok)throw Error(r.status===429?'quota':'unavailable');
  let raw='',buf='',done=false;const reader=r.body.getReader(),decoder=new TextDecoder();
  for(;;){let chunk=await reader.read();if(chunk.done)break;buf+=decoder.decode(chunk.value,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){let line=buf.slice(0,i);buf=buf.slice(i+1);if(!line.trim())continue;let item=JSON.parse(line);if(item.error)throw Error(item.error);if(item.part)raw+=item.part;if(item.done)done=true;
   // Show the reply as soon as the JSON string begins arriving.
   const match=raw.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)/);
   if(match&&page==='practice'&&session===s){let partial;try{partial=JSON.parse('"'+match[1]+'"')}catch{continue}let typing=document.querySelector('#typing');if(typing){typing.innerHTML='<span class="chat-avatar">'+icon('spark')+'</span><div class="bubble live-reply"></div>'}const el=typing?.querySelector('.live-reply');if(el)el.textContent=partial;scrollChat()}
  }}
  if(!done)throw Error('incomplete');let j=JSON.parse(raw);if(typeof j.reply!=='string'||!j.reply.trim())throw Error('invalid');reply={text:j.reply,feedback:typeof j.feedback==='string'?j.feedback:''};
 }catch(error){reply=guided(t,s);if(settings.ai)reply.feedback=(error.message==='quota'?'AI quota reached. Guided practice · ':'AI unavailable. Guided practice · ')+reply.feedback}
 finally{clearTimeout(timer);if(pending===s)pending=null}
 if(session!==s)return;s.messages.push({role:'assistant',...reply,time:stamp()});if(page==='practice'){render();speak(reply.text)}
}
function mic(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;let status=document.querySelector('#status');if(!R){status.textContent='Speech input is unavailable here. Please type your message.';return}if(recognition){recognition.stop();return}let r=new R();recognition=r;r.lang='en-US';r.onstart=()=>{document.querySelector('[data-mic]')?.classList.add('live');status.textContent='Listening…'};r.onresult=e=>{let a=document.querySelector('#answer');if(a)a.value=e.results[0][0].transcript};r.onerror=()=>{status.textContent='Microphone unavailable. Check permission or type instead.'};r.onend=()=>{recognition=null;document.querySelector('[data-mic]')?.classList.remove('live')};try{r.start()}catch{recognition=null;status.textContent='Could not start microphone.'}}
function switchProfile(id){active=id;save('sp-active',id);settings.name=id==='default'?read('sp-main-name',''):(profiles.find(p=>p.id===id)?.name||'');save('sp-settings-v2',settings);render()}
function installHelp(){let d=document.createElement('dialog');d.className='install-dialog';d.innerHTML='<div class="tile-icon">'+icon('phone')+'</div><h2>Install SpeakPath</h2><p>On iPhone, open this page in Safari, tap Share, then Add to Home Screen.</p><p>On Android, open in Chrome, tap the menu, then Install app or Add to Home screen.</p><p class="muted">Use the secure app link shared by your family organiser.</p><button class="primary" data-close>Got it</button>';document.body.append(d);d.showModal();d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>d.remove()}
async function install(){if(installPrompt){await installPrompt.prompt();installPrompt=null}else installHelp()}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('appinstalled',()=>{installPrompt=null});
function bind(){
 document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
 document.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{level=b.dataset.level;render()});
 document.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>{let t=topics[level][+b.dataset.topic];start(t[0],level,t[3])});
 document.querySelector('[data-start]')?.addEventListener('click',()=>{let t=topics[level][0];start(t[0],level,t[3])});
 document.querySelector('[data-end]')?.addEventListener('click',()=>go('progress'));
 document.querySelector('[data-mic]')?.addEventListener('click',mic);
 document.querySelector('[data-speak]')?.addEventListener('click',()=>speak(session.messages.filter(m=>m.role==='assistant').at(-1).text,true));
 document.querySelectorAll('[data-install]').forEach(b=>b.onclick=install);
 document.querySelector('#compose')?.addEventListener('submit',e=>{e.preventDefault();stop();send(document.querySelector('#answer').value)});
 document.querySelector('#custom-form')?.addEventListener('submit',e=>{e.preventDefault();let n=document.querySelector('#topic-name').value.trim();if(n)start(n,document.querySelector('#custom-level').value)});
 document.querySelector('#profile')?.addEventListener('change',e=>switchProfile(e.target.value));
 document.querySelector('#add-profile')?.addEventListener('submit',e=>{e.preventDefault();let n=document.querySelector('#new-profile').value.trim();if(!n)return;let id=globalThis.crypto?.randomUUID?.()||String(Date.now());profiles.push({id,name:n});save('sp-profiles',profiles);switchProfile(id)});
 document.querySelector('#settings-form')?.addEventListener('submit',e=>{e.preventDefault();settings={name:document.querySelector('#name').value.trim(),voice:document.querySelector('#voice').checked,naturalVoice:document.querySelector('#natural').checked,speaker:document.querySelector('#speaker').value,ai:document.querySelector('#ai').checked};if(active==='default')save('sp-main-name',settings.name);else{profiles=profiles.map(p=>p.id===active?{...p,name:settings.name}:p);save('sp-profiles',profiles)}save('sp-settings-v2',settings);document.querySelector('#saved').textContent='Settings saved.'});
}
render();fetch('/api/config').then(r=>r.json()).then(c=>{configured=c.configured;if(page==='practice'){const status=document.querySelector('#status');if(status&&configured===false)status.textContent='Guided mode · online AI is not configured.'}}).catch(()=>{configured=false});if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
