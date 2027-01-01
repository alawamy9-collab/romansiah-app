export const isGeneralManager=role=>String(role||'').trim().toLowerCase()==='owner';
export const enteredLocked=(role,row)=>!!row?.entered&&!isGeneralManager(role);
export const documentEnteredLocked=(role,row,child='invoice_items')=>!isGeneralManager(role)&&!!(row?.entered||row?.[child]?.some(line=>line.entered));
export const enteredLockMessage='تم الإدخال: التعديل والحذف وإلغاء الإدخال من صلاحيات المدير العام فقط';
