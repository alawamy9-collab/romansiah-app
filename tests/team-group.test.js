import test from 'node:test';
import assert from 'node:assert/strict';
import {TEAM_GROUP_ID,teamPeer,normalizeGroupMessage,isInbound} from '../src/team-group.js';
test('shared group represents one conversation independent of author; read receipts are individual',()=>{
 const message={id:'m',sender_id:'a',created_at:'2027-01-01T00:00:00Z',team_group_receipts:[{user_id:'b',read_at:'now',delivered_at:'now'},{user_id:'c',read_at:null,delivered_at:'now'}]};
 const a=normalizeGroupMessage(message,'a'),b=normalizeGroupMessage(message,'b'),c=normalizeGroupMessage(message,'c'),d=normalizeGroupMessage(message,'new');
 assert.equal(teamPeer(a,'a'),TEAM_GROUP_ID);assert.equal(teamPeer(c,'c'),TEAM_GROUP_ID);
 assert.equal(isInbound(a,'a'),false);assert.equal(isInbound(b,'b'),true);assert.equal(b.read_at,'now');assert.equal(c.read_at,null);assert.equal(a.group_read_count,1);assert.equal(a.group_member_count,2);assert.equal(a.read_at,null);assert.ok(a.delivered_at);
 assert.equal(isInbound(d,'new'),false);assert.ok(d.read_at);
 assert.equal(teamPeer({sender_id:'a',recipient_id:'b'},'a'),'b');
});
