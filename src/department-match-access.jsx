import {useEffect,useState} from 'react';
import {supabase} from './supabase';
import {departmentMatchAllowed} from './department-match-access.js';
export function useDepartmentMatchAccess(profile){
 const [scopes,Scopes]=useState({});
 useEffect(()=>{let live=true;Scopes({});const actions=['edit','delete'];Promise.all(actions.flatMap(action=>[profile.id,'00000000-0000-0000-0000-000000000000'].map(owner=>supabase.rpc('has_item_permission',{p_section_key:'department_invoice_matches',p_item_key:'matches',p_action_key:action,p_owner_user_id:owner})))).then(rs=>{if(live)Scopes(Object.fromEntries(actions.map((a,i)=>[a,{own:rs[i*2].data===true,others:rs[i*2+1].data===true}])))});return()=>{live=false}},[profile.id,profile.role,profile.branch_id]);
 return {canEdit:r=>departmentMatchAllowed(profile,r,'edit',scopes),canDelete:r=>departmentMatchAllowed(profile,r,'delete',scopes)};
}
export async function deleteDepartmentMatch(row){
 const r=await supabase.rpc('delete_department_invoice_match',{p_id:row.id,p_updated_at:row.updated_at});if(r.error)throw r.error;
}
