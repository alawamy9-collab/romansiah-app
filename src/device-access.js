import {registerPlugin} from '@capacitor/core';
const Bridge=registerPlugin('RomansiahDevice');
export const isAndroidPhone=()=>window.Capacitor?.getPlatform?.()==='android';
export async function deviceId(){if(!isAndroidPhone())return null;const r=await Bridge.identify();if(!r.id)throw Error('تعذر تحديد الهاتف');return r.id}
export async function sendDeviceSms(phone,body){if(!isAndroidPhone())throw Error('الإرسال من شريحة الهاتف متاح في نسخة أندرويد فقط');const n=String(phone).replace(/[^0-9+]/g,'');if(!/^\+?\d{7,15}$/.test(n))throw Error('رقم الهاتف غير صحيح');const r=await Bridge.sendSms({phone:n,body});if(!r.submitted)throw Error('لم يؤكد الهاتف تسليم الرسالة لشبكة الاتصالات');return r}
export async function updateBadge(n){n=Math.max(0,Math.floor(Number(n)||0));try{if(isAndroidPhone())await Bridge.setBadge({count:n});else if(n&&navigator.setAppBadge)await navigator.setAppBadge(n);else if(!n&&navigator.clearAppBadge)await navigator.clearAppBadge()}catch(e){console.warn('Badge not supported',e)}}

// Native Android audio recorder; keep the bytes on the phone until the user sends.
export const startNativeVoice=token=>Bridge.startVoice({token});
export const stopNativeVoice=token=>Bridge.stopVoice({token});
export const cancelNativeVoice=token=>Bridge.cancelVoice({token});
