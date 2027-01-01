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
