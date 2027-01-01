export const TEAM_GROUP_ID='team-group';
export const isTeamGroupMessage=row=>row?.is_group===true;
export const teamPeer=(row,userId)=>isTeamGroupMessage(row)?TEAM_GROUP_ID:row.sender_id===userId?row.recipient_id:row.sender_id;
export function normalizeGroupMessage(row,userId){
 const receipts=row.team_group_receipts||[];
 const own=row.sender_id===userId;
 const receipt=receipts.find(r=>r.user_id===userId);
 const allRead=receipts.length>0&&receipts.every(r=>r.read_at);
 const allDelivered=receipts.length>0&&receipts.every(r=>r.delivered_at);
 return {...row,is_group:true,subject:'رسالة تواصل الفريق',recipient_id:null,recipient_name:'فريق العمل',
  sender_archived:false,recipient_archived:false,
  read_at:own?(allRead?row.created_at:null):(receipt?receipt.read_at:row.created_at),
  delivered_at:own?(allDelivered?row.created_at:null):(receipt?receipt.delivered_at:row.created_at),
  group_read_count:receipts.filter(r=>r.read_at).length,group_member_count:receipts.length,
  group_inbound:!own&&!!receipt};
}
export const isInbound=(row,userId)=>isTeamGroupMessage(row)?row.group_inbound===true:row.recipient_id===userId;
