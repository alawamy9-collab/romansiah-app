import {useEffect,useRef,useState} from 'react';
import {App} from '@capacitor/app';
import {supabase} from './supabase';
import {setCurrentTeamView} from './team-conversation-presence.js';
function sessionId(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
export function useTeamConversationPresence(profile,key){
 const session=useRef(null),sequence=useRef(0);
 if(!session.current)session.current=sessionId();
 const [visibleKey,VisibleKey]=useState(null);
 useEffect(()=>{
  const native=!!window.Capacitor?.isNativePlatform?.();
  let nativeActive=!native,closed=false,listener=null,stateVersion=0,last;
  const send=(conversation)=>{
   const seq=++sequence.current;
   supabase.rpc('set_team_conversation_presence',{p_session:session.current,p_conversation:conversation,p_sequence:seq})
    .then(({error})=>{if(error)console.warn('Conversation presence:',error.message)}).catch(()=>{});
  };
  const update=(force=false)=>{
   if(closed)return;
   const viewing=!!key&&document.visibilityState==='visible'&&(native?nativeActive:document.hasFocus());
   const conversation=viewing?key:null;
   setCurrentTeamView(viewing?{userId:profile.id,key}:null);VisibleKey(conversation);
   if(conversation!==last||(force&&conversation)){last=conversation;send(conversation)}
  };
  const hide=()=>{if(closed)return;last=null;setCurrentTeamView(null);VisibleKey(null);send(null)};
  const refresh=()=>update();
  if(native){
   App.addListener('appStateChange',({isActive})=>{stateVersion++;nativeActive=isActive;update()}).then(handle=>{if(closed)handle.remove();else listener=handle}).catch(()=>{});
   const version=stateVersion;
   App.getState().then(({isActive})=>{if(!closed&&version===stateVersion){nativeActive=isActive;update()}}).catch(()=>{});
  }
  document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);window.addEventListener('blur',refresh);
  window.addEventListener('pagehide',hide);window.addEventListener('pageshow',refresh);window.addEventListener('online',refresh);
  update();const interval=setInterval(()=>update(true),4000);
  return()=>{closed=true;clearInterval(interval);setCurrentTeamView(null);send(null);listener?.remove();document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);window.removeEventListener('blur',refresh);window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',refresh);window.removeEventListener('online',refresh)};
 },[profile.id,profile.branch_id,key]);
 return !!key&&visibleKey===key;
}
