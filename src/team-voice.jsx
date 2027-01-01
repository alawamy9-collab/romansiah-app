import React,{useEffect,useRef,useState} from 'react';
import {Mic,Square,Trash2,Play,Pause} from 'lucide-react';
import {MAX_VOICE_SECONDS,MAX_VOICE_BYTES,voiceFormat,voiceTime,safeAudio} from './team-voice.js';

export function VoicePlayer({file,blob,label='رسالة صوتية'}){
 const [url,Url]=useState(''),[playing,Playing]=useState(false),[position,Position]=useState(0),[duration,Duration]=useState(0),[failed,Failed]=useState(false);
 const a=useRef(null);
 useEffect(()=>{let object;Url('');Playing(false);Position(0);Duration(0);Failed(false);
  try{if(blob)object=URL.createObjectURL(blob);else if(file&&safeAudio(file.mime)){const bytes=Uint8Array.from(atob(file.content_base64||file.data),c=>c.charCodeAt(0));object=URL.createObjectURL(new Blob([bytes],{type:file.mime}));}if(object)Url(object)}catch{Failed(true)}
  return()=>{if(object)URL.revokeObjectURL(object)};
 },[blob,file?.id,file?.data,file?.content_base64,file?.mime]);
 const hinted=Number(/_(\d+)s\./.exec(file?.file_name||file?.name||'')?.[1])||0;
 const total=duration||hinted;
 useEffect(()=>{const pause=e=>{if(e.detail!==a.current)a.current?.pause()};window.addEventListener('romansiah-voice-play',pause);return()=>window.removeEventListener('romansiah-voice-play',pause)},[]);
 function toggle(){if(!a.current)return;if(a.current.paused){window.dispatchEvent(new CustomEvent('romansiah-voice-play',{detail:a.current}));a.current.play().catch(()=>Failed(true))}else a.current.pause()}
 return <div className="rc-audio" dir="rtl"><audio ref={a} src={url||undefined} preload="metadata" onPlay={()=>Playing(true)} onPause={()=>Playing(false)} onEnded={()=>{Playing(false);Position(0);if(a.current)a.current.currentTime=0}} onTimeUpdate={()=>Position(a.current?.currentTime||0)} onLoadedMetadata={()=>{if(Number.isFinite(a.current?.duration))Duration(a.current.duration)}} onDurationChange={()=>{if(Number.isFinite(a.current?.duration))Duration(a.current.duration)}} onError={()=>Failed(true)}/>
 <button type="button" className="rc-audio-play" disabled={!url||failed} onClick={toggle} aria-label={playing?'إيقاف مؤقت':'تشغيل التسجيل'}>{playing?<Pause size={20}/>:<Play size={20}/>}</button>
 <div className="rc-audio-content"><input aria-label="موضع تشغيل التسجيل" type="range" min="0" max={total||1} step=".1" value={Math.min(position,total||1)} disabled={!total||failed} onChange={e=>{if(a.current){a.current.currentTime=Number(e.target.value);Position(Number(e.target.value))}}}/><div><span>{failed?'تعذر تشغيل الصوت':label}</span><time dir="ltr">{voiceTime(playing?position:total||position)}</time></div></div><span className="rc-audio-mic"><Mic size={19}/></span></div>
}

export function useVoiceRecorder(onError){
 const [phase,Phase]=useState('idle'),[elapsed,Elapsed]=useState(0),[draft,Draft]=useState(null);
 const current=useRef(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancel()}},[]);
 function release(s){clearInterval(s.timer);s.stream?.getTracks().forEach(t=>t.stop())}
 function cancel(){const s=current.current;current.current=null;if(s){s.cancelled=true;try{if(s.recorder?.state!=='inactive')s.recorder?.stop()}catch{}release(s)}if(mounted.current){Phase('idle');Draft(null);Elapsed(0)}}
 async function start(){
  if(current.current||draft)return;
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder){onError('التسجيل الصوتي يحتاج متصفحاً أو نسخة تطبيق تدعم الميكروفون.');return}
  const s={cancelled:false};current.current=s;Phase('requesting');Elapsed(0);
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});s.stream=stream;
   if(s.cancelled||!mounted.current||current.current!==s){release(s);return}
   const [mime]=voiceFormat();const options={audioBitsPerSecond:32000,...(mime?{mimeType:mime}:{})};
   const recorder=new MediaRecorder(stream,options);s.recorder=recorder;const parts=[];let size=0;
   recorder.ondataavailable=e=>{if(e.data?.size){parts.push(e.data);size+=e.data.size;if(size>MAX_VOICE_BYTES){s.tooLarge=true;if(recorder.state!=='inactive')recorder.stop()}}};
   recorder.onerror=()=>{if(current.current===s){cancel();onError('تعذر تسجيل الصوت. حاول مرة أخرى.')}};
   recorder.onstop=()=>{release(s);if(s.cancelled||!mounted.current||current.current!==s)return;current.current=null;
    const type=recorder.mimeType||parts[0]?.type||mime;const blob=new Blob(parts,{type});const seconds=Math.max(1,Math.round((Date.now()-s.started)/1000));
    if(s.tooLarge||blob.size>MAX_VOICE_BYTES||!blob.size||!safeAudio(type)){Phase('idle');Elapsed(0);onError('تعذر حفظ التسجيل أو تجاوز حجمه 2 ميجابايت.');return}
    const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';
    const file=new File([blob],'رسالة صوتية_'+seconds+'s.'+ext,{type});
    Draft({file,blob,seconds});Phase('preview');
   };
   s.started=Date.now();recorder.start(250);Phase('recording');
   s.timer=setInterval(()=>{const seconds=Math.floor((Date.now()-s.started)/1000);Elapsed(Math.min(seconds,MAX_VOICE_SECONDS));if(seconds>=MAX_VOICE_SECONDS&&recorder.state!=='inactive')recorder.stop()},200);
  }catch(e){if(current.current===s){cancel();onError(e.name==='NotAllowedError'?'اسمح للتطبيق باستخدام الميكروفون أولاً.':'تعذر فتح الميكروفون: '+(e.message||'خطأ غير معروف'))}else release(s)}
 }
 function stop(){const s=current.current;if(s?.recorder?.state==='recording'){Phase('finishing');s.recorder.stop()}}
 return {phase,elapsed,draft,start,stop,cancel};
}
export function RecordingBar({voice}){
 return <div className="rc-recording"><button type="button" onClick={voice.cancel} aria-label="إلغاء التسجيل"><Trash2 size={20}/></button>{voice.phase==='recording'||voice.phase==='finishing'?<><span className="rc-record-dot"/><time dir="ltr">{voiceTime(voice.elapsed)}</time><span className="rc-record-label">جارٍ التسجيل</span><button type="button" className="rc-stop" disabled={voice.phase==='finishing'} onClick={voice.stop} aria-label="إيقاف التسجيل ومعاينته"><Square size={18}/></button></>:<span className="rc-record-label">في انتظار إذن الميكروفون…</span>}</div>
}
