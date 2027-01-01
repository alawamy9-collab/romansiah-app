export function isProtectedMatch(row){return !!row&&(row.status==='approved'||row.status==='cancelled'||!!row.approved_at)}
export function departmentMatchAllowed(profile,row,action,scopes){
 if(!row||!profile?.is_active)return false;
 const owner=String(profile.role||'').trim().toLowerCase()==='owner';
 if(isProtectedMatch(row))return owner;
 if(owner)return true;
 return scopes?.[action]?.[row.created_by===profile.id?'own':'others']===true;
}
