import {useEffect,useState,useRef} from 'react';
import {supabase} from './supabase';
import {setMaterialCatalog} from './model-material-identity.js';
import {applyManufacturingFormReviews} from './manufacturing-form-catalog.js';
export const FORM_REVIEW_CHANGED='romansiah:manufacturing-forms-changed';
export const FORM_REVIEW_SAVED='romansiah:manufacturing-review-saved';
export async function loadApprovedFormReviews(branch){
 const rows=[];
 for(let i=0;;i+=400){
  const {data,error}=await supabase.from('manufacturing_form_reviews').select('form_key,approved').eq('branch_id',branch).not('approved','is',null).order('form_key').range(i,i+399);
  if(error)throw error;rows.push(...(data||[]));if((data||[]).length<400)return rows;
 }
}
// Load before the manufacturing modules mount; protect against stale branch responses.
export function useManufacturingReviewSync(profile){
 const branch=profile?.is_active?profile.branch_id:null,[state,State]=useState({branch:null,ready:false,error:''}),[retry,Retry]=useState(0),request=useRef(0);
 useEffect(()=>{
  const epoch=++request.current;let live=true,sequence=0;
  setMaterialCatalog([]);applyManufacturingFormReviews([]);
  State({branch,ready:false,error:''});
  if(!branch)return ()=>{live=false;};
  async function refresh(){
   const n=++sequence;
   try{
    const [rows,items]=await Promise.all([loadApprovedFormReviews(branch),supabase.from('inventory_items').select('item_code,name,warehouse_aliases,warehouse_links,is_active').eq('branch_id',branch).limit(5000)]);
    if(!live||epoch!==request.current||n!==sequence)return;
    const catalogChanged=!items.error&&setMaterialCatalog(items.data||[]);const changed=applyManufacturingFormReviews(rows)||catalogChanged;
    State({branch,ready:true,error:''});
    if(changed){window.dispatchEvent(new Event(FORM_REVIEW_CHANGED));window.dispatchEvent(new Event('romansiah:warehouse-changed'));}
   }catch(e){
    if(live&&epoch===request.current&&n===sequence)State(old=>({branch,ready:old.branch===branch&&old.ready,error:e.message||'تعذر تحميل النماذج المعتمدة'}));
   }
  }
  const saved=e=>{if(e.detail?.branchId===branch)refresh()};
  const focus=()=>{if(document.visibilityState==='visible')refresh()};
  refresh();window.addEventListener(FORM_REVIEW_SAVED,saved);window.addEventListener('romansiah:catalog-changed',focus);
  document.addEventListener('visibilitychange',focus);window.addEventListener('focus',focus);
  const interval=setInterval(focus,30000);
  return()=>{live=false;clearInterval(interval);window.removeEventListener(FORM_REVIEW_SAVED,saved);window.removeEventListener('romansiah:catalog-changed',focus);document.removeEventListener('visibilitychange',focus);window.removeEventListener('focus',focus)};
 },[branch,retry]);
 return {ready:!!branch&&state.branch===branch&&state.ready,error:state.branch===branch?state.error:'',retry:()=>Retry(x=>x+1)};
}

export function useManufacturingReviewRevision(){
 const [revision,Revision]=useState(0);
 useEffect(()=>{const handler=()=>Revision(v=>v+1);window.addEventListener(FORM_REVIEW_CHANGED,handler);return()=>window.removeEventListener(FORM_REVIEW_CHANGED,handler)},[]);
 return revision;
}
