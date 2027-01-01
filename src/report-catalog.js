export const REPORT_CATALOG=[
 ['all','كل الأقسام - تقرير شامل',null],
 ['delivery','التوصيل','delivery'],['nutrition','التغذية','nutrition'],
 ['warehouse','البضاعة المطلوبة والواصلة','warehouse'],
 ['finance','الأستاذ العام - القبض والصرف والقيود','documents'],
 ['purchases','المشتريات','purchases'],['cashboxes','الصناديق','cashboxes'],
 ['violations','المخالفات','violations'],['customers','العملاء','delivery'],
 ['sales','المبيعات','sales'],['manufacturing','إدارة التصنيع','stocktake_reports'],
 ['warehouse_management','إدارة المخزون','warehouse_management'],
 ['cashier_reconciliation','مطابقة صندوق الكاشير','cashier_reconciliation'],
 ['department_invoice_matches','مطابقة فواتير الأقسام','department_invoice_matches'],
 ['wallets','المحافظ الإلكترونية','wallets'],['team_messages','تواصل الفريق','team_messages'],
 ['catalog','دليل الأصناف','catalog']
].map(([id,label,permission])=>({id,label,permission}));
export const SPECIAL_REPORTS=new Set(['sales','manufacturing','warehouse_management','cashier_reconciliation','department_invoice_matches','wallets','team_messages','catalog']);
export const accessibleReports=canAccess=>REPORT_CATALOG.filter(x=>!x.permission||canAccess(x.permission));
