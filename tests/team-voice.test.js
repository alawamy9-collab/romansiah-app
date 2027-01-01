import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceFormat,safeAudio,isVoice,voiceTime,REACTIONS,MAX_VOICE_SECONDS} from '../src/team-voice.js';
test('voice selects supported recording format and handles unavailable recorder',()=>{
 assert.equal(voiceFormat({isTypeSupported:x=>x==='audio/webm;codecs=opus'})[1],'webm');
 assert.equal(voiceFormat({isTypeSupported:x=>x==='audio/mp4'})[1],'m4a');
 assert.equal(voiceFormat(null),null);
});
test('voice MIME whitelist excludes non-audio or injected MIME',()=>{
 assert.ok(safeAudio('audio/webm;codecs=opus'));assert.ok(safeAudio('audio/mp4;codecs=mp4a.40.2'));
 assert.ok(!safeAudio('text/html'));assert.ok(!safeAudio('audio/webm;evil=foo'));
 assert.ok(isVoice({mime:'audio/webm',name:'رسالة صوتية_10s.webm'}));
 assert.equal(voiceTime(65),'01:05');assert.equal(MAX_VOICE_SECONDS,120);assert.equal(new Set(REACTIONS).size,REACTIONS.length);
});

import {decodeVoicePayload,encodeTeamAttachment,MAX_VOICE_BYTES} from '../src/team-voice.js';
test('native recording is retained as binary audio and sent as exact base64 without FileReader',async()=>{
 const bytes=Uint8Array.from({length:32000},(_,i)=>i%256);
 const data=Buffer.from(bytes).toString('base64');
 const draft=decodeVoicePayload({data,mime:'audio/mp4',seconds:4});
 assert.equal(draft.name,'رسالة صوتية_4s.m4a');assert.equal(draft.payload.data,data);
 assert.deepEqual(new Uint8Array(await draft.blob.arrayBuffer()),bytes);
 assert.deepEqual(await encodeTeamAttachment(draft.blob,draft.name),draft.payload);
 assert.throws(()=>decodeVoicePayload({data:'',mime:'audio/mp4',seconds:1}),/غير صالح/);
 assert.throws(()=>decodeVoicePayload({data,mime:'text/html',seconds:1}),/غير صالح/);
 await assert.rejects(encodeTeamAttachment(new Blob([]),'empty.wav'),/فارغ/);
 await assert.rejects(encodeTeamAttachment(new Blob([new Uint8Array(MAX_VOICE_BYTES+1)]),'big.wav'),/2 ميجابايت/);
});
