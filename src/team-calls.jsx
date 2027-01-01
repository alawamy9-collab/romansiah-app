import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Phone,PhoneOff,Video,VideoOff,Mic,MicOff,UserRound,Volume2,X} from 'lucide-react';
import {supabase} from './supabase';
import {CALL_ACTIVE,CALL_END_LABELS,mediaConstraints,callDuration,stopMedia,gatherIce} from './team-call-core.js';
import './team-calls.css';
const rpc=async(name,args)=>{const r=await supabase.rpc(name,args);if(r.error)throw Error(r.error.message);return r.data};
const mediaError=e=>e?.name==='NotAllowedError'?'اسمح بالوصول إلى الميكروفون والكاميرا من إعدادات التطبيق.':e?.name==='NotFoundError'?'الميكروفون أو الكاميرا غير متاحين على هذا الجهاز.':e?.message||'تعذر الاتصال';
const iceServers=[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}];

export function useTeamCall(profile,enabled){
 const [view,View]=useState(null),[notice,Notice]=useState(''),[local,Local]=useState(null),[remote,Remote]=useState(null),[muted,Muted]=useState(false),[camera,Camera]=useState(true);
 const ref=useRef(null),alive=useRef(false),noticeTimer=useRef(null),pollNow=useRef(null),enabledRef=useRef(false);
 enabledRef.current=!!enabled;
 const publish=s=>{if(alive.current&&ref.current===s)View({id:s.id,kind:s.kind,name:s.name,phase:s.phase,incoming:s.incoming,connectedAt:s.connectedAt||null})};
 function showNotice(text){if(!alive.current)return;clearTimeout(noticeTimer.current);Notice(text);noticeTimer.current=setTimeout(()=>Notice(''),5500)}
 function release(s){if(!s)return;s.closed=true;clearTimeout(s.connectTimer);clearTimeout(s.disconnectTimer);stopMedia(s.stream);stopMedia(s.remote);if(s.pc){s.pc.ontrack=null;s.pc.onconnectionstatechange=null;s.pc.oniceconnectionstatechange=null;try{s.pc.close()}catch{}}}
 function close(s,text=''){if(ref.current!==s)return;ref.current=null;release(s);if(alive.current){View(null);Local(null);Remote(null);Muted(false);Camera(true);if(text)showNotice(text)}}
 async function end(s=ref.current,reason='ended',message=''){if(!s)return;const registered=s.registered;close(s,message);if(registered)try{await rpc('finish_team_call',{p_id:s.id,p_reason:reason})}catch(e){if(alive.current)showNotice('تعذر إبلاغ الطرف الآخر بانتهاء المكالمة. سيغلق الاتصال تلقائياً.')}}
 function watchConnection(s){clearTimeout(s.connectTimer);s.connectTimer=setTimeout(()=>{if(ref.current===s&&!s.connectedAt)end(s,'failed','تعذر الربط بين الشبكتين. تحقق من الإنترنت وحاول مجدداً.')},35000)}
 async function setup(s){
  if(!globalThis.RTCPeerConnection||!navigator.mediaDevices?.getUserMedia)throw Error('هذا الجهاز أو المتصفح لا يدعم الاتصال الصوتي والفيديو.');
  const stream=await navigator.mediaDevices.getUserMedia(mediaConstraints(s.kind));
  if(ref.current!==s||s.closed||!enabledRef.current){stopMedia(stream);throw Error('تم إلغاء الاتصال')}
  s.stream=stream;Local(stream);Muted(false);Camera(s.kind==='video');
  const pc=new RTCPeerConnection({iceServers});s.pc=pc;s.remote=new MediaStream();Remote(s.remote);
  for(const track of stream.getTracks())pc.addTrack(track,stream);
  pc.ontrack=e=>{if(ref.current!==s)return;for(const track of e.streams?.[0]?.getTracks()||[e.track])if(!s.remote.getTracks().some(x=>x.id===track.id))s.remote.addTrack(track);Remote(new MediaStream(s.remote.getTracks()))};
  const check=()=>{if(ref.current!==s)return;const state=pc.connectionState,ice=pc.iceConnectionState;
   if(state==='connected'||['connected','completed'].includes(ice)){clearTimeout(s.connectTimer);clearTimeout(s.disconnectTimer);s.connectedAt=s.connectedAt||Date.now();s.phase='connected';publish(s)}
   else if(state==='failed'||ice==='failed'){end(s,'failed','تعذر إنشاء الاتصال. قد تحتاج الشبكة إلى خادم ترحيل TURN.')}
   else if(state==='disconnected'||ice==='disconnected'){s.phase='reconnecting';publish(s);clearTimeout(s.disconnectTimer);s.disconnectTimer=setTimeout(()=>end(s,'failed','انقطع الاتصال بالإنترنت'),15000)}
  };
  pc.onconnectionstatechange=check;pc.oniceconnectionstatechange=check;
  return pc;
 }
 async function start(person,kind){
  if(!enabledRef.current||!person?.id||!['audio','video'].includes(kind))return;
  if(ref.current){showNotice('لديك مكالمة حالية');return}
  if(!navigator.onLine){showNotice('لا يوجد اتصال بالإنترنت');return}
  const s={id:crypto.randomUUID(),name:person.full_name,kind,incoming:false,phase:'preparing',registered:false};ref.current=s;publish(s);
  try{
   const pc=await setup(s);await pc.setLocalDescription(await pc.createOffer());await gatherIce(pc);
   if(ref.current!==s||s.closed)return;
   const row=await rpc('start_team_call',{p_id:s.id,p_recipient:person.id,p_kind:kind,p_offer:pc.localDescription.sdp});
   s.registered=true;
   if(ref.current!==s||s.closed){await rpc('finish_team_call',{p_id:s.id,p_reason:'ended'}).catch(()=>{});return}
   s.row=row;s.phase='ringing';publish(s);pollNow.current?.();
  }catch(e){if(ref.current===s){if(s.registered)await end(s,'failed',mediaError(e));else close(s,mediaError(e))}}
 }
 async function accept(){
  const s=ref.current;if(!s?.incoming||s.phase!=='incoming'||!s.row?.offer)return;
  s.phase='preparing';publish(s);
  try{
   const pc=await setup(s);await pc.setRemoteDescription({type:'offer',sdp:s.row.offer});await pc.setLocalDescription(await pc.createAnswer());await gatherIce(pc);
   if(ref.current!==s||s.closed)return;
   const row=await rpc('answer_team_call',{p_id:s.id,p_answer:pc.localDescription.sdp});
   if(ref.current!==s||s.closed){await rpc('finish_team_call',{p_id:s.id,p_reason:'ended'}).catch(()=>{});return}
   s.row=row;if(!s.connectedAt){s.phase='connecting';watchConnection(s);publish(s)}
  }catch(e){if(ref.current===s)await end(s,'failed',mediaError(e))}
 }
 function toggleMute(){const s=ref.current;if(!s?.stream)return;const audio=s.stream.getAudioTracks();const next=audio.some(t=>t.enabled);audio.forEach(t=>t.enabled=!next);Muted(next)}
 function toggleCamera(){const s=ref.current;if(!s?.stream||s.kind!=='video')return;const tracks=s.stream.getVideoTracks();const next=!tracks.some(t=>t.enabled);tracks.forEach(t=>t.enabled=next);Camera(next)}
 useEffect(()=>{
  if(!profile?.id||!enabled)return;
  alive.current=true;let gone=false,inFlight=false;
  const uid=profile.id;
  const poll=async()=>{
   if(gone||inFlight||!enabledRef.current||!navigator.onLine)return;
   const existing=ref.current;if(existing&&!existing.registered)return;
   inFlight=true;
   try{
    const row=await rpc('poll_team_call',{p_id:existing?.id||null});
    if(gone||ref.current!==existing)return;
    if(existing)existing.pollErrorAt=null;
    if(!row){if(existing)close(existing,'انتهت المكالمة');return}
    if(!CALL_ACTIVE.includes(row.status)){if(existing)close(existing,CALL_END_LABELS[row.status]||'انتهت المكالمة');return}
    if(!existing){
     if(row.status!=='ringing'||row.recipient_id!==uid)return;
     const s={id:row.id,name:row.caller_name,kind:row.kind,incoming:true,phase:'incoming',registered:true,row};ref.current=s;publish(s);return;
    }
    existing.row=row;
    if(row.status==='accepted'&&!existing.incoming&&existing.pc&&row.answer&&!existing.remoteSet){
     existing.remoteSet=true;existing.phase='connecting';publish(existing);watchConnection(existing);
     try{await existing.pc.setRemoteDescription({type:'answer',sdp:row.answer})}catch(e){await end(existing,'failed',mediaError(e))}
    }
   }catch(e){if(existing&&ref.current===existing){if(!existing.pollErrorAt)existing.pollErrorAt=Date.now();else if(Date.now()-existing.pollErrorAt>30000)await end(existing,'failed','تعذر التواصل مع خادم الاتصال')}}finally{inFlight=false}
  };
  pollNow.current=poll;poll();const timer=setInterval(poll,2000);const onVisible=()=>{if(document.visibilityState==='visible')poll()};window.addEventListener('online',poll);document.addEventListener('visibilitychange',onVisible);
  return()=>{gone=true;alive.current=false;pollNow.current=null;clearInterval(timer);clearTimeout(noticeTimer.current);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',onVisible);const s=ref.current;if(s){ref.current=null;release(s);if(s.registered)rpc('finish_team_call',{p_id:s.id,p_reason:'ended'}).catch(()=>{})}View(null);Local(null);Remote(null);Notice('')};
 },[profile?.id,enabled]);
 useEffect(()=>{if(view?.phase!=='incoming')return;const sound=new Audio('./romansiah_team_notification.mp3');const ring=()=>{sound.currentTime=0;sound.play().catch(()=>{});navigator.vibrate?.([180,100,180])};ring();const timer=setInterval(ring,3500);return()=>{clearInterval(timer);sound.pause();navigator.vibrate?.(0)}},[view?.id,view?.phase]);
 useEffect(()=>{const back=e=>{if(!ref.current)return;e.preventDefault();if(['connected','connecting','reconnecting'].includes(ref.current.phase)&&!window.confirm('إنهاء المكالمة؟'))return;end()};window.addEventListener('romansiah:back-call',back);return()=>window.removeEventListener('romansiah:back-call',back)},[]);
 return {view,notice,local,remote,muted,camera,start,accept,end:()=>end(),toggleMute,toggleCamera,dismissNotice:()=>Notice('')};
}

function Media({stream,muted=false,video=false,className='',label}){
 const el=useRef(null),[blocked,Blocked]=useState(false);
 useEffect(()=>{if(!el.current)return;const node=el.current;node.srcObject=stream||null;Blocked(false);if(stream)node.play().catch(()=>Blocked(true));return()=>{node.srcObject=null}},[stream]);
 const props={ref:el,autoPlay:true,playsInline:true,muted,className};
 return <>{video?<video {...props} aria-label={label}/>:<audio {...props}/>} {blocked&&!muted&&<button type="button" className="rtc-unblock" onClick={()=>el.current?.play().then(()=>Blocked(false)).catch(()=>{})}><Volume2 size={19}/> تشغيل الصوت</button>}</>
}

export function TeamCallOverlay({call}){
 const {view,notice,local,remote,muted,camera}=call;const [now,Now]=useState(Date.now());
 useEffect(()=>{if(!view?.connectedAt)return;const timer=setInterval(()=>Now(Date.now()),1000);Now(Date.now());return()=>clearInterval(timer)},[view?.connectedAt]);
 if(!view&&!notice)return null;
 const statuses={incoming:'مكالمة واردة',preparing:'جارٍ تجهيز الاتصال…',ringing:'جارٍ الاتصال…',connecting:'جارٍ ربط المكالمة…',connected:'متصل',reconnecting:'جاري إعادة الاتصال…'};
 return createPortal(<>{notice&&<div className="rtc-notice" role="status" dir="rtl">{notice}<button onClick={call.dismissNotice} aria-label="إغلاق"><X size={18}/></button></div>}{view&&<div className="rtc-overlay" role="dialog" aria-modal="true" aria-label={view.kind==='video'?'مكالمة فيديو':'مكالمة صوتية'} dir="rtl">
 <section className={'rtc-panel '+(view.kind==='video'?'rtc-video':'')}><header><span>الرومانسية · {view.kind==='video'?'مكالمة فيديو':'مكالمة صوتية'}</span><h2>{view.name}</h2><p>{statuses[view.phase]||''}{view.connectedAt?' · '+callDuration(now-view.connectedAt):''}</p></header>
 <div className="rtc-stage">{view.kind==='video'&&remote?<Media stream={remote} video className="rtc-remote" label="فيديو الطرف الآخر"/>:<><div className="rtc-avatar"><UserRound size={62}/></div>{remote&&<Media stream={remote}/>}</>}{view.kind==='video'&&local&&camera&&<div className="rtc-self"><Media stream={local} muted video className="rtc-local" label="معاينة كاميرتك"/></div>}</div>
 <div className="rtc-controls">{view.phase==='incoming'?<><button type="button" className="rtc-action rtc-accept" onClick={call.accept}>{view.kind==='video'?<Video/>:<Phone/>}<span>قبول</span></button><button type="button" className="rtc-action rtc-end" onClick={call.end}><PhoneOff/><span>رفض</span></button></>:<>{local&&<button type="button" className={'rtc-action '+(muted?'rtc-toggled':'')} onClick={call.toggleMute}>{muted?<MicOff/>:<Mic/>}<span>{muted?'تشغيل الميكروفون':'كتم الصوت'}</span></button>}{view.kind==='video'&&local&&<button type="button" className={'rtc-action '+(!camera?'rtc-toggled':'')} onClick={call.toggleCamera}>{camera?<Video/>:<VideoOff/>}<span>{camera?'إيقاف الكاميرا':'تشغيل الكاميرا'}</span></button>}<button type="button" className="rtc-action rtc-end" onClick={call.end}><PhoneOff/><span>{view.phase==='connected'?'إنهاء':'إلغاء الاتصال'}</span></button></>}</div>
 </section></div>}</>,document.body)
}
