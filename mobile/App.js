import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Animated,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Speech from 'expo-speech';
import {useAudioPlayer,setAudioModeAsync} from 'expo-audio';
import {File,Paths} from 'expo-file-system';
import {ExpoSpeechRecognitionModule,useSpeechRecognitionEvent} from 'expo-speech-recognition';
import {DEFAULT_API_URL} from './config';
import {topics} from './topics';

const C={bg:'#F3F5EE',ink:'#183B32',muted:'#63766B',line:'#DCE5D9',green:'#24513E',lime:'#C7ED89',white:'#FFFFFF',soft:'#E5EFDC'};
const levels=Object.keys(topics);
const voices=['asteria','luna','apollo'];
const icon=(name,size=22,color=C.ink)=><Ionicons name={name} size={size} color={color}/>;
function Button({label,iconName,onPress,secondary=false,disabled=false}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[S.button,secondary?S.secondary:S.primary,pressed&&S.pressed,disabled&&{opacity:.5}]}>{iconName&&icon(iconName,20,secondary?C.ink:C.white)}<Text style={[S.buttonText,{color:secondary?C.ink:C.white}]}>{label}</Text></Pressable>;
}
function Typing(){
 const a=useRef(new Animated.Value(0)).current;
 useEffect(()=>{const loop=Animated.loop(Animated.sequence([Animated.timing(a,{toValue:1,duration:650,useNativeDriver:true}),Animated.timing(a,{toValue:0,duration:650,useNativeDriver:true})]));loop.start();return()=>loop.stop()},[a]);
 return <View style={S.typing}>{[0,1,2].map(i=><Animated.View key={i} style={[S.dot,{opacity:a.interpolate({inputRange:[0,1],outputRange:[.35+i*.12,1]}),transform:[{translateY:a.interpolate({inputRange:[0,1],outputRange:[0,-3-i]})}]}]}/>)}</View>;
}
function validUrl(value){
 try{const u=new URL(value.trim());return (u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','10.0.2.2'].includes(u.hostname)))&&!u.username&&!u.password&&!u.search&&!u.hash?u.toString().replace(/\/$/,''):null}catch{return null}
}
async function request(base,path,data,token){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),95000);
 try{
  const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data),signal:ctrl.signal});
  if(!r.ok){let e=Error(r.status===401?'Please sign in again.':r.status===429?'Free AI quota reached or too many requests.':'Tutor is unavailable. Try again shortly.');e.status=r.status;throw e}
  return path==='/v1/speech'?await r.arrayBuffer():await r.json();
 }finally{clearTimeout(timer)}
}
function App(){
 const player=useAudioPlayer(null);
 const [ready,setReady]=useState(false),[page,setPage]=useState('home'),[level,setLevel]=useState('Beginner');
 const [profile,setProfile]=useState('Learner'),[profiles,setProfiles]=useState(['Learner']),[history,setHistory]=useState([]);
 const [base,setBase]=useState(DEFAULT_API_URL),[token,setToken]=useState(''),[draftUrl,setDraftUrl]=useState(DEFAULT_API_URL),[code,setCode]=useState('');
 const [voice,setVoice]=useState('asteria'),[autoVoice,setAutoVoice]=useState(true);
 const [topic,setTopic]=useState(''),[custom,setCustom]=useState(''),[messages,setMessages]=useState([]),[answer,setAnswer]=useState('');
 const [busy,setBusy]=useState(false),[listening,setListening]=useState(false),[notice,setNotice]=useState('');
 const [connecting,setConnecting]=useState(false);
 const scroll=useRef(null),active=useRef(0),speechSeq=useRef(0),files=useRef([]),messagesRef=useRef([]),turns=useRef(0);
 useEffect(()=>{
  (async()=>{
   try{
    const saved=JSON.parse(await AsyncStorage.getItem('sp-mobile')||'{}');
    const t=await SecureStore.getItemAsync('sp-token');
    const b=saved.base||DEFAULT_API_URL;setBase(b);setDraftUrl(b);setToken(t||'');
    setProfile(saved.profile||'Learner');setProfiles(saved.profiles||['Learner']);setHistory(saved.history||[]);
    setVoice(saved.voice||'asteria');setAutoVoice(saved.autoVoice??true);
   }catch{}finally{setReady(true)}
  })();
  setAudioModeAsync({playsInSilentMode:true}).catch(()=>{});
  return()=>{speechSeq.current++;for(const f of files.current)try{f.delete()}catch{}};
 },[]);
 useEffect(()=>{if(ready)AsyncStorage.setItem('sp-mobile',JSON.stringify({base,profile,profiles,history,voice,autoVoice})).catch(()=>{})},[ready,base,profile,profiles,history,voice,autoVoice]);
 useSpeechRecognitionEvent('start',()=>setListening(true));
 useSpeechRecognitionEvent('end',()=>setListening(false));
 useSpeechRecognitionEvent('result',e=>{const t=e.results[0]?.transcript;if(t)setAnswer(t)});
 useSpeechRecognitionEvent('error',e=>{setListening(false);setNotice(e.error==='not-allowed'?'Microphone permission was denied. You can type instead.':'Speech input unavailable. Try again or type.')});
 function haltVoice(){speechSeq.current++;try{player.pause()}catch{}Speech.stop().catch(()=>{})}
 function leave(){
  active.current++;haltVoice();try{ExpoSpeechRecognitionModule.abort()}catch{}
  if(page==='chat'&&turns.current>0){
   const item={id:Date.now(),profile,topic,level,turns:turns.current,date:new Date().toISOString()};
   setHistory(h=>[item,...h]);turns.current=0;
  }
  setBusy(false);setNotice('');setPage('home');
 }
 async function say(text,force=false){
  if(!text||(!autoVoice&&!force))return;
  haltVoice();const seq=speechSeq.current;
  try{
   if(!base||!token)throw Error('No connection');
   const bytes=await request(base,'/v1/speech',{text:text.slice(0,500),speaker:voice},token);
   if(seq!==speechSeq.current)return;
   const file=new File(Paths.cache,'tutor-'+Date.now()+'.mp3');file.create();file.write(new Uint8Array(bytes));
   files.current.push(file);if(files.current.length>12){try{files.current.shift().delete()}catch{}}
   player.replace({uri:file.uri});player.play();
  }catch{
   if(seq!==speechSeq.current)return;
   Speech.speak(text,{language:'en-US',rate:.94,pitch:1.0});
   setNotice('Using your device voice while natural audio is unavailable.');
  }
 }
 function begin(n,q){
  if(!n.trim())return;
  if(!base||!token){setNotice('Connect your family account in Settings first.');setPage('settings');return}
  active.current++;turns.current=0;setTopic(n.trim());setAnswer('');setNotice('');
  const initial=[{role:'assistant',content:q||'Let’s talk about '+n.trim()+'. What comes to mind first?'}];
  messagesRef.current=initial;setMessages(initial);setPage('chat');say(initial[0].content);
 }
 async function send(){
  const t=answer.trim();if(!t||busy)return;
  haltVoice();try{ExpoSpeechRecognitionModule.stop()}catch{}
  const id=active.current;
  const next=[...messagesRef.current,{role:'user',content:t}];
  messagesRef.current=next;setMessages(next);setAnswer('');setBusy(true);setNotice('');
  try{
   const result=await request(base,'/v1/chat',{topic,level,messages:next.slice(-8).map(({role,content})=>({role,content}))},token);
   if(id!==active.current)return;
   const updated=[...next,{role:'assistant',content:result.reply,feedback:result.feedback}];
   messagesRef.current=updated;setMessages(updated);turns.current++;say(result.reply);
  }catch(e){
   if(id!==active.current)return;
   setNotice(e.message||'Could not reach the tutor. Check your connection.');
   if(e.status===401){setToken('');SecureStore.deleteItemAsync('sp-token').catch(()=>{})}
   // Keep the user's message visible. Retry sends it again without duplicating it.
  }finally{if(id===active.current)setBusy(false)}
 }
 async function retry(){
  if(busy||messagesRef.current.at(-1)?.role!=='user')return;
  const last=messagesRef.current.at(-1);messagesRef.current=messagesRef.current.slice(0,-1);
  setMessages(messagesRef.current);setAnswer(last.content);setNotice('');
 }
 async function mic(){
  haltVoice();
  if(listening){ExpoSpeechRecognitionModule.stop();return}
  try{
   const permission=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
   if(!permission.granted){setNotice('Allow microphone access to speak, or type your answer.');return}
   setNotice('');ExpoSpeechRecognitionModule.start({lang:'en-US',interimResults:true,continuous:false});
  }catch{setNotice('Speech recognition is unavailable on this phone.')}
 }
 async function connect(){
  const url=validUrl(draftUrl);if(!url){setNotice('Enter a valid HTTPS server URL.');return}
  if(!code.trim()){setNotice('Enter your family access code.');return}
  setConnecting(true);setNotice('Connecting. A sleeping free server may take about a minute.');
  try{
   const result=await request(url,'/v1/login',{code:code.trim()});
   await SecureStore.setItemAsync('sp-token',result.token);
   setBase(url);setToken(result.token);setCode('');setNotice('Connected successfully.');
  }catch(e){setNotice(e.message||'Could not connect to the server.')}
  finally{setConnecting(false)}
 }
 async function signOut(){haltVoice();await SecureStore.deleteItemAsync('sp-token');setToken('');setNotice('Signed out.')}
 function navigate(p){if(page==='chat'){active.current++;haltVoice();try{ExpoSpeechRecognitionModule.abort()}catch{};if(turns.current){setHistory(h=>[{id:Date.now(),profile,topic,level,turns:turns.current,date:new Date().toISOString()},...h]);turns.current=0}setBusy(false)}setNotice('');setPage(p)}
 if(!ready)return <SafeAreaView style={S.root}><ActivityIndicator color={C.green}/></SafeAreaView>;
 const nav=[['home','home-outline','Home'],['progress','stats-chart-outline','Progress'],['settings','settings-outline','Settings']];
 return <SafeAreaView style={S.root} edges={['top','left','right','bottom']}>
  {page==='chat'?<KeyboardAvoidingView style={S.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
   <View style={S.chatHead}>
    <Pressable accessibilityLabel="Finish practice" onPress={leave} style={S.circle}>{icon('arrow-back')}</Pressable>
    <View style={[S.circle,{backgroundColor:C.green}]}>{icon('sparkles',22,C.lime)}</View>
    <View style={S.flex}><Text style={S.headTitle} numberOfLines={1}>{topic}</Text><Text style={S.sub}>English tutor · {level}</Text></View>
    <Pressable accessibilityLabel="Play last tutor reply" style={S.circle} onPress={()=>say(messages.filter(m=>m.role==='assistant').at(-1)?.content,true)}>{icon('volume-high-outline')}</Pressable>
   </View>
   <ScrollView ref={scroll} style={S.chatArea} contentContainerStyle={S.chatContent} onContentSizeChange={()=>scroll.current?.scrollToEnd({animated:true})} keyboardShouldPersistTaps="handled">
    {messages.map((m,i)=><View key={i} style={[S.msgRow,m.role==='user'&&{justifyContent:'flex-end'}]}>
     {m.role==='assistant'&&<View style={S.bot}>{icon('sparkles',16,C.lime)}</View>}
     <View style={{maxWidth:'82%'}}><View style={[S.bubble,m.role==='user'?S.mine:S.theirs]}><Text style={[S.message,m.role==='user'&&{color:C.ink}]}>{m.content}</Text></View>
      {!!m.feedback&&<View style={S.feedback}>{icon('bulb-outline',15,'#765B20')}<Text style={S.feedbackText}>{m.feedback}</Text></View>}
      {m.role==='assistant'&&<Pressable accessibilityLabel="Play message" onPress={()=>say(m.content,true)} style={S.play}>{icon('volume-medium-outline',17,C.muted)}</Pressable>}
     </View>
    </View>)}
    {busy&&<Typing/>}
   </ScrollView>
   {!!notice&&<View style={S.notice}><Text style={S.noticeText}>{notice}</Text>{messages.at(-1)?.role==='user'&&!busy&&<Pressable onPress={retry}><Text style={S.link}>Edit & retry</Text></Pressable>}</View>}
   <View style={S.composer}>
    <Pressable accessibilityLabel={listening?'Stop listening':'Speak'} onPress={mic} style={[S.mic,listening&&{backgroundColor:'#B34D39'}]}>{icon(listening?'stop':'mic-outline',23,C.white)}</Pressable>
    <TextInput style={S.input} placeholder={listening?'Listening…':'Message your tutor…'} placeholderTextColor={C.muted} value={answer} onChangeText={setAnswer} maxLength={2000} multiline/>
    <Pressable accessibilityLabel="Send message" disabled={busy||!answer.trim()} onPress={send} style={[S.mic,{opacity:busy||!answer.trim()?.length?.valueOf()?0.55:1}]}>{icon('send',20,C.white)}</Pressable>
   </View>
  </KeyboardAvoidingView>:<>
   <ScrollView contentContainerStyle={S.content} keyboardShouldPersistTaps="handled">
    <View style={S.brand}><View style={S.logo}>{icon('chatbubbles',22,C.lime)}</View><Text style={S.brandText}>SpeakPath</Text></View>
    {page==='home'&&<>
     <LinearGradient colors={['#183B32','#315C43']} style={S.hero}>
      <Text style={S.eyebrow}>ENGLISH PRACTICE</Text><Text style={S.heroTitle}>Speak with confidence</Text>
      <Text style={S.heroText}>A little conversation every day.</Text>
      <Button label="Start a conversation" iconName="mic-outline" onPress={()=>begin(topics[level][0][0],topics[level][0][2])}/>
     </LinearGradient>
     <Text style={S.section}>Explore topics</Text>
     <View style={S.pills}>{levels.map(l=><Pressable key={l} onPress={()=>setLevel(l)} style={[S.pill,l===level&&S.pillActive]}><Text style={[S.pillText,l===level&&{color:C.white}]}>{l}</Text></Pressable>)}</View>
     <View style={S.grid}>{topics[level].map(([n,i,q])=><Pressable key={n} onPress={()=>begin(n,q)} style={({pressed})=>[S.card,pressed&&S.pressed]}><View style={S.tile}>{icon(i,24,C.green)}</View><Text style={S.cardTitle}>{n}</Text><Text style={S.sub}>{level}</Text></Pressable>)}</View>
     <Text style={S.section}>Your own topic</Text><TextInput style={S.field} value={custom} onChangeText={setCustom} maxLength={100} placeholder="e.g. Cricket, college, interviews" placeholderTextColor={C.muted}/>
     <Button label="Start custom topic" iconName="arrow-forward" onPress={()=>begin(custom)}/>
    </>}
    {page==='progress'&&<>
     <Text style={S.section}>Your progress</Text><Text style={S.sub}>Profile · {profile}</Text>
     <View style={S.statRow}><View style={S.stat}><Text style={S.statNum}>{history.filter(h=>h.profile===profile).length}</Text><Text>Sessions</Text></View>
     <View style={S.stat}><Text style={S.statNum}>{history.filter(h=>h.profile===profile).reduce((a,h)=>a+h.turns,0)}</Text><Text>Answers</Text></View></View>
     <Text style={S.section}>Recent practice</Text>
     {history.filter(h=>h.profile===profile).map(h=><View key={h.id} style={S.listItem}><Text style={S.cardTitle}>{h.topic}</Text><Text style={S.sub}>{h.level} · {h.turns} answers · {new Date(h.date).toLocaleDateString()}</Text></View>)}
     {!history.some(h=>h.profile===profile)&&<Text style={S.sub}>Finish a conversation to see it here.</Text>}
    </>}
    {page==='settings'&&<>
     <Text style={S.section}>Settings</Text>
     <Text style={S.label}>Family profile</Text><View style={S.pills}>{profiles.map(p=><Pressable key={p} onPress={()=>setProfile(p)} style={[S.pill,p===profile&&S.pillActive]}><Text style={[S.pillText,p===profile&&{color:C.white}]}>{p}</Text></Pressable>)}</View>
     <ProfileAdder onAdd={n=>{if(!profiles.includes(n))setProfiles(p=>[...p,n]);setProfile(n)}}/>
     <Text style={S.label}>Tutor voice</Text><View style={S.pills}>{voices.map(v=><Pressable key={v} onPress={()=>setVoice(v)} style={[S.pill,v===voice&&S.pillActive]}><Text style={[S.pillText,v===voice&&{color:C.white}]}>{v[0].toUpperCase()+v.slice(1)}</Text></Pressable>)}</View>
     <Pressable style={S.listItem} onPress={()=>setAutoVoice(v=>!v)} accessibilityRole="switch" accessibilityState={{checked:autoVoice}}><Text style={S.cardTitle}>{autoVoice?'✓ ':''}Read replies aloud</Text></Pressable>
     <Text style={S.label}>Server connection</Text><Text style={S.sub}>Enter the family server URL and access code once.</Text>
     <TextInput style={S.field} value={draftUrl} onChangeText={setDraftUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://your-service.onrender.com" placeholderTextColor={C.muted}/>
     <TextInput style={S.field} value={code} onChangeText={setCode} secureTextEntry autoCapitalize="none" placeholder="Family access code" placeholderTextColor={C.muted}/>
     <Button label={connecting?'Connecting…':token?'Reconnect':'Connect'} iconName="link-outline" disabled={connecting} onPress={connect}/>
     {!!token&&<Button label="Sign out" secondary onPress={signOut}/>}
     {!!notice&&<Text style={S.noticeText}>{notice}</Text>}
    </>}
   </ScrollView>
   <View style={S.nav}>{nav.map(([p,i,label])=><Pressable key={p} onPress={()=>navigate(p)} style={[S.navItem,page===p&&S.navActive]}>{icon(i,22,page===p?C.green:C.muted)}<Text style={[S.navText,page===p&&{color:C.green}]}>{label}</Text></Pressable>)}</View>
  </>}
 </SafeAreaView>;
}
function ProfileAdder({onAdd}){
 const [n,setN]=useState('');
 return <View style={S.row}><TextInput style={[S.field,S.flex]} value={n} onChangeText={setN} maxLength={30} placeholder="Family member name"/><Button label="Add" secondary onPress={()=>{if(n.trim()){onAdd(n.trim());setN('')}}}/></View>;
}
export default function Root(){return <SafeAreaProvider><App/></SafeAreaProvider>}
const S=StyleSheet.create({
 root:{flex:1,backgroundColor:C.bg},flex:{flex:1},content:{padding:20,paddingBottom:30,gap:12},
 brand:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:4},logo:{width:42,height:42,borderRadius:15,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},
 brandText:{fontSize:24,fontWeight:'800',letterSpacing:-1,color:C.ink},hero:{borderRadius:26,padding:23,gap:10},
 eyebrow:{color:C.lime,fontSize:11,fontWeight:'800',letterSpacing:2},heroTitle:{color:C.white,fontSize:36,fontWeight:'800',letterSpacing:-1.7,lineHeight:39},heroText:{color:'#DFEADF',fontSize:16,marginBottom:4},
 button:{paddingVertical:13,paddingHorizontal:17,borderRadius:15,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},primary:{backgroundColor:C.green},secondary:{backgroundColor:C.white,borderWidth:1,borderColor:C.line},buttonText:{fontSize:15,fontWeight:'700'},pressed:{opacity:.75,transform:[{scale:.98}]},
 section:{fontSize:25,fontWeight:'800',letterSpacing:-.8,color:C.ink,marginTop:10},pills:{flexDirection:'row',flexWrap:'wrap',gap:8},pill:{borderWidth:1,borderColor:C.line,backgroundColor:C.white,paddingVertical:9,paddingHorizontal:13,borderRadius:22},pillActive:{backgroundColor:C.green,borderColor:C.green},pillText:{color:C.ink,fontSize:13,fontWeight:'700'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:10},card:{width:'48%',backgroundColor:C.white,borderRadius:20,borderWidth:1,borderColor:C.line,padding:15,gap:8,minHeight:130},tile:{width:43,height:43,borderRadius:14,backgroundColor:C.soft,alignItems:'center',justifyContent:'center'},cardTitle:{fontSize:16,fontWeight:'700',color:C.ink},sub:{fontSize:13,color:C.muted,lineHeight:19},field:{borderWidth:1,borderColor:C.line,backgroundColor:C.white,borderRadius:14,padding:13,fontSize:15,color:C.ink,minHeight:48},label:{fontSize:16,fontWeight:'700',color:C.ink,marginTop:10},row:{flexDirection:'row',alignItems:'center',gap:8},
 nav:{flexDirection:'row',justifyContent:'space-around',backgroundColor:C.white,borderTopWidth:1,borderColor:C.line,padding:8},navItem:{alignItems:'center',gap:3,padding:8,minWidth:80,borderRadius:14},navActive:{backgroundColor:C.soft},navText:{fontSize:11,fontWeight:'700',color:C.muted},
 chatHead:{flexDirection:'row',alignItems:'center',gap:9,padding:12,backgroundColor:C.white,borderBottomWidth:1,borderColor:C.line},circle:{width:39,height:39,borderRadius:20,backgroundColor:C.soft,alignItems:'center',justifyContent:'center'},headTitle:{fontSize:18,fontWeight:'800',color:C.ink},chatArea:{flex:1,backgroundColor:'#EAF0E4'},chatContent:{padding:14,gap:15},msgRow:{flexDirection:'row',alignItems:'flex-end',gap:8},bot:{width:30,height:30,borderRadius:15,backgroundColor:C.green,alignItems:'center',justifyContent:'center'},bubble:{paddingVertical:11,paddingHorizontal:14,borderRadius:18},mine:{backgroundColor:'#D1E9B1',borderBottomRightRadius:4},theirs:{backgroundColor:C.white,borderBottomLeftRadius:4},message:{fontSize:16,lineHeight:23,color:C.ink},feedback:{flexDirection:'row',gap:6,backgroundColor:'#FAF1D8',padding:9,borderRadius:12,marginTop:6},feedbackText:{flex:1,color:'#69572D',fontSize:13},play:{padding:6,alignSelf:'flex-start'},typing:{flexDirection:'row',gap:5,padding:14,backgroundColor:C.white,borderRadius:16,alignSelf:'flex-start'},dot:{height:7,width:7,borderRadius:4,backgroundColor:C.muted},
 composer:{flexDirection:'row',alignItems:'center',gap:8,padding:10,backgroundColor:C.white},mic:{width:42,height:42,borderRadius:22,backgroundColor:C.green,alignItems:'center',justifyContent:'center'},input:{flex:1,maxHeight:110,backgroundColor:C.bg,borderRadius:20,paddingHorizontal:14,paddingVertical:10,color:C.ink,fontSize:15},
 notice:{backgroundColor:'#FAF1D8',padding:9,gap:5},noticeText:{fontSize:13,color:'#735825'},link:{color:C.green,fontWeight:'700'},statRow:{flexDirection:'row',gap:12},stat:{flex:1,backgroundColor:C.soft,padding:18,borderRadius:18},statNum:{fontSize:30,fontWeight:'800',color:C.ink},listItem:{backgroundColor:C.white,borderRadius:15,padding:14,gap:4,borderWidth:1,borderColor:C.line}
});
