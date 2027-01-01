export const MAX_VOICE_SECONDS=120;
export const MAX_VOICE_BYTES=2097152;
const FORMATS=[['audio/webm;codecs=opus','webm'],['audio/ogg;codecs=opus','ogg'],['audio/mp4;codecs=mp4a.40.2','m4a'],['audio/mp4','m4a'],['audio/webm','webm']];
export function voiceFormat(Recorder=globalThis.MediaRecorder){
 if(!Recorder)return null;
 return FORMATS.find(([mime])=>Recorder.isTypeSupported?.(mime))||['','webm'];
}
export function safeAudio(mime=''){return /^(audio\/(webm|ogg|mp4|mpeg|wav|x-wav|aac|x-m4a|3gpp))(?:;\s*codecs=[a-zA-Z0-9., "'-]+)?$/i.test(mime)}
export const isVoice=f=>safeAudio(f.mime)&&String(f.file_name||f.name||'').startsWith('رسالة صوتية');
export function voiceTime(seconds){const s=Math.max(0,Math.floor(seconds||0));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
export const REACTIONS=['👍','❤️','😂','😮','😢','🙏','🔥','👏','✅','😍','💯','🤝'];
export const COMPOSER_EMOJI=['😀','😂','😊','😍','👍','❤️','🙏','👏','🔥','✅','🤝','💯','😮','😢','🎉','💪','👌','🤔','🌹','😅','😊','📌','🍗','☕'];

export function decodeVoicePayload(result){
 const data=String(result?.data||''),mime=String(result?.mime||'');
 if(!safeAudio(mime)||!data||data.length>Math.ceil(MAX_VOICE_BYTES/3)*4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(data))throw Error('التسجيل الصوتي غير صالح أو تجاوز 2 ميجابايت');
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 if(!bytes.length||bytes.length>MAX_VOICE_BYTES)throw Error('التسجيل الصوتي فارغ أو كبير');
 const seconds=Math.max(1,Math.min(MAX_VOICE_SECONDS,Math.round(Number(result.seconds)||1)));
 const ext=mime.includes('mp4')?'m4a':mime.includes('ogg')?'ogg':'webm';
 const name='رسالة صوتية_'+seconds+'s.'+ext;
 return {blob:new Blob([bytes],{type:mime}),name,seconds,payload:{name,mime,data}};
}
export async function encodeTeamAttachment(blob,name=blob?.name,mime=blob?.type||'application/octet-stream'){
 if(!blob?.size)throw Error('المرفق فارغ');
 if(blob.size>MAX_VOICE_BYTES)throw Error('الحد الأقصى للمرفق 2 ميجابايت');
 const bytes=new Uint8Array(await blob.arrayBuffer()),chunks=[];
 for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
 return {name,mime,data:btoa(chunks.join(''))};
}
