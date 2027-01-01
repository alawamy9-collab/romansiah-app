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
