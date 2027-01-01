export const CALL_ACTIVE=['ringing','accepted'];
export const CALL_END_LABELS={declined:'تم رفض المكالمة',cancelled:'أُلغي الاتصال',ended:'انتهت المكالمة',missed:'لم يتم الرد',failed:'تعذر الاتصال'};
export function mediaConstraints(kind){return {audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:kind==='video'?{facingMode:'user',width:{ideal:640},height:{ideal:480}}:false}}
export function callDuration(ms){const seconds=Math.max(0,Math.floor(ms/1000));return [Math.floor(seconds/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':')}
export function stopMedia(stream){stream?.getTracks().forEach(t=>t.stop())}
export function gatherIce(pc,timeout=9000){
 if(pc.iceGatheringState==='complete')return Promise.resolve();
 return new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve()};const changed=()=>{if(pc.iceGatheringState==='complete'||pc.signalingState==='closed')done()};timer=setTimeout(done,timeout);pc.addEventListener('icegatheringstatechange',changed);changed()})
}
