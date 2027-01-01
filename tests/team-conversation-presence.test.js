import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldMuteTeamNotification,setCurrentTeamView} from '../src/team-conversation-presence.js';
const base={section_key:'team_messages',target_table:'team_messages',operation_type:'INSERT',conversation_key:'peer'};
test('only the exact visible chat silences an incoming notification',()=>{
 setCurrentTeamView({userId:'me',key:'peer'});
 assert.equal(shouldMuteTeamNotification(base,'me'),true);
 assert.equal(shouldMuteTeamNotification({...base,conversation_key:'other'},'me'),false);
 assert.equal(shouldMuteTeamNotification({...base,target_table:'team_calls'},'me'),false);
 assert.equal(shouldMuteTeamNotification({...base,section_key:'warehouse'},'me'),false);
 assert.equal(shouldMuteTeamNotification(base,'other'),false);
 setCurrentTeamView(null);
 assert.equal(shouldMuteTeamNotification(base,'me'),false);
});
test('group chat is separate from private chats and other operations',()=>{
 const group={...base,target_table:'team_group_messages',conversation_key:'team-group'};
 const view={userId:'me',key:'team-group'};
 assert.equal(shouldMuteTeamNotification(group,'me',view),true);
 assert.equal(shouldMuteTeamNotification(base,'me',view),false);
 assert.equal(shouldMuteTeamNotification({...group,operation_type:'UPDATE'},'me',view),false);
});
