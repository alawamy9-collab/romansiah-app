import test from 'node:test';
import assert from 'node:assert/strict';
import {mediaConstraints,callDuration,stopMedia,gatherIce} from '../src/team-call-core.js';
test('voice calls do not request camera; video defaults to front camera',()=>{
 assert.equal(mediaConstraints('audio').video,false);
 assert.equal(mediaConstraints('video').video.facingMode,'user');
 assert.equal(mediaConstraints('audio').audio.echoCancellation,true);
 assert.equal(callDuration(65000),'01:05');
});
test('ICE wait resolves immediately on completion and media tracks stop',async()=>{
 const pc=new EventTarget();pc.iceGatheringState='gathering';const pending=gatherIce(pc,1000);pc.iceGatheringState='complete';pc.dispatchEvent(new Event('icegatheringstatechange'));await pending;
 let stopped=0;stopMedia({getTracks:()=>[{stop:()=>stopped++},{stop:()=>stopped++}]});assert.equal(stopped,2);
});
