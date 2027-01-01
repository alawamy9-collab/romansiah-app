// Only an exact, foreground conversation may mute a chat notification.
let currentView=null;
export function setCurrentTeamView(view){currentView=view}
export function shouldMuteTeamNotification(notification,userId,view=currentView){
 return !!(view&&view.userId===userId&&view.key&&notification?.section_key==='team_messages'
  &&['team_messages','team_group_messages'].includes(notification.target_table)
  &&String(notification.operation_type).toUpperCase()==='INSERT'
  &&notification.conversation_key===view.key);
}
