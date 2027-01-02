import {makeManufacturingPeriod,manufacturingEntryDate} from '../src/manufacturing-period.js';
import test from 'node:test';
import {getFalafelStandard,isFalafelMaterial,taamiyaRawRequirements,isTaamiyaProductionProduct,canonicalTaamiyaRawName} from '../src/manufacturing-standards.js';
import assert from 'node:assert/strict';
import {dayShift,grossQuantity,issueQuantities,warehouseMaterial,warehouseHistory,carriedMaterialRows,departmentOpeningIssues,departmentActualUsage} from '../src/stocktake-balances.js';
import {correctedIncomingMaterials,correctedDepartmentRecipes,canonicalHotDrinksMaterial,departmentProductUnit} from '../src/manufacturing-departments.js';
const seeds=[
 {balance_date:'2026-12-23',department:'المخزون',material_name:'دجاج',quantity:100,unit:'حبة'},
 {balance_date:'2026-12-23',department:'المخزون',material_name:'صدور دجاج',quantity:20000,unit:'جرام'},
 {balance_date:'2026-12-23',department:'المخزون',material_name:'الجبن المالح',quantity:3000,unit:'جرام'}
];
test('gross minus remaining is nonnegative net; closing balances are saved independently',()=>{
 assert.deepEqual(issueQuantities('10','3'),{entered_gross_quantity:10,issued_quantity:7,remaining_quantity:3});
 assert.deepEqual(issueQuantities('0','0'),{entered_gross_quantity:0,issued_quantity:0,remaining_quantity:0});
 assert.deepEqual(issueQuantities('3','4'),{entered_gross_quantity:3,issued_quantity:0,remaining_quantity:4});
 assert.equal(issueQuantities('3','-1'),null);
 assert.deepEqual(issueQuantities('','0'),{entered_gross_quantity:0,issued_quantity:0,remaining_quantity:0});
 assert.deepEqual(issueQuantities('','8'),{entered_gross_quantity:0,issued_quantity:0,remaining_quantity:8});
 assert.deepEqual(issueQuantities('0','8'),{entered_gross_quantity:0,issued_quantity:0,remaining_quantity:8});
 assert.equal(issueQuantities('',''),null);
 assert.equal(grossQuantity({entered_gross_quantity:0,gross_issued_quantity:8,remaining_quantity:8,issued_quantity:0}),0);
 assert.equal(grossQuantity({issued_quantity:7}),7);
 assert.equal(grossQuantity({entered_gross_quantity:10,issued_quantity:7,remaining_quantity:3}),10);
});
test('whole chicken never includes breasts or weight-based movements',()=>{
 assert.deepEqual(warehouseMaterial('حبة دجاج','حبة',2),{key:'chicken',quantity:2});
 assert.deepEqual(warehouseMaterial('صدور الدجاج','كيلو',1.3),{key:'breasts',quantity:1300});
 assert.deepEqual(warehouseMaterial('جبن مالح','جرام',50),{key:'cheese',quantity:50});
 assert.equal(warehouseMaterial('دجاج','كيلو',4),null);
 assert.equal(warehouseMaterial('الجبن','حبة',4),null);
});
test('seed at end of 23, next day opening and skip across unrecorded days',()=>{
 const issues=[
  {issue_date:'2026-12-24',department:'البروست',material_name:'دجاج',unit:'حبة',issued_quantity:9,remaining_quantity:1},
  {issue_date:'2026-12-24',department:'الشاورما',material_name:'صدور دجاج',unit:'كيلو',issued_quantity:1},
  {issue_date:'2026-12-26',department:'المقبلات',material_name:'الجبن المالح',unit:'جرام',issued_quantity:50}
 ];
 const day=warehouseHistory([],issues,seeds,'2026-12-24','2026-12-24')[0];
 assert.deepEqual(day.items.map(x=>[x.opening,x.closing]),[[100,90],[20000,19000],[3000,3000],[null,null]]);
 const gap=warehouseHistory([],issues,seeds,'2026-12-29','2026-12-29')[0];
 assert.deepEqual(gap.items.map(x=>x.opening),[90,19000,2950,null]);
});
test('legacy manual checkpoint affects only chicken and preserves cheese/breasts carry',()=>{
 const saved=[{report_date:'2026-12-29',remaining_from_yesterday:175.5,purchases_today:40,chicken_opening_manual:true,breasts_opening:null,cheese_opening:null}];
 const [day]=warehouseHistory(saved,[],seeds,'2026-12-29','2026-12-29');
 assert.deepEqual(day.items.map(x=>x.closing),[215.5,20000,3000,null]);
 const [auto]=warehouseHistory([{...saved[0],chicken_opening_manual:false}],[],seeds,'2026-12-30','2026-12-30');
 assert.equal(auto.items[0].opening,140);
});
test('returns are available on following day, without a duplicated issue',()=>{
 const issue={issue_date:'2026-12-29',department:'الشاورما',material_name:'صدور دجاج',remaining_quantity:80,issued_quantity:120,unit:'جرام'};
 assert.equal(carriedMaterialRows([], [issue],'2026-12-29','2026-12-29').length,0);
 const rows=carriedMaterialRows([], [issue],'2026-12-30','2026-12-30');
 assert.equal(rows.length,1);assert.equal(rows[0].quantity,80);assert.equal(rows[0].available_date,'2026-12-30');
 assert.equal(dayShift('2026-12-31',1),'2027-01-01');
});
test('prior department and recipe corrections still apply',()=>{
 assert.ok(!correctedIncomingMaterials('البروست',[{item_name:'خبز عيش',unit:'كيس'}]).some(m=>m.item_name==='خبز عيش'));
 assert.ok(!correctedIncomingMaterials('الشاورما',[{item_name:'الخبز العربي',unit:'حبة'}]).some(m=>m.item_name==='الخبز العربي'));
 assert.equal(departmentProductUnit('الشاورما','شاورما','نفر'),'صحن');
 assert.ok(correctedIncomingMaterials('الشوايه',[]).some(x=>x.item_name==='دجاج'));
 assert.ok(correctedIncomingMaterials('الطعميه',[]).some(x=>x.item_name==='صحون سفري شبس'));
 const recipes=correctedDepartmentRecipes([],'المقبلات');
 assert.equal(recipes.find(x=>x.product_name==='سحاوق جبن').materials.find(m=>m.material_name==='الجبن المالح').standard_quantity,50);
 assert.equal(canonicalHotDrinksMaterial('المشروبات الساخنة','قلص سفري','حبة').name,'قلاصات عادي سفري');
 assert.equal(canonicalHotDrinksMaterial('المشروبات الساخنة','الشاهي','جرام').name,'شاي');
});

test('all department opening balances count on the next day once, but warehouse stock never counts as issued',()=>{
 const opening=[
  {balance_date:'2026-12-23',department:'المضغوط',material_name:'الغاز',quantity:3,unit:'لتر'},
  {balance_date:'2026-12-23',department:'المضغوط',material_name:'رز الديوان',quantity:'3.4',unit:'كيلو'},
  {balance_date:'2026-12-23',department:'الخبز',material_name:'الخبز العربي',quantity:73,unit:'حبة'},
  ...seeds
 ];
 const rows=departmentOpeningIssues(opening,'2026-12-24','2026-12-24');
 assert.equal(rows.length,3);
 assert.deepEqual(rows.map(x=>x.issued_quantity),[3,3.4,73]);
 assert.ok(rows.every(x=>x.issue_date==='2026-12-24'&&x.remaining_quantity===0&&x.opening_balance));
 assert.equal(rows[0].issued_quantity+issueQuantities('20','16').issued_quantity,7);
 assert.deepEqual(departmentOpeningIssues(opening,'2026-12-23','2026-12-23'),[]);
 assert.deepEqual(departmentOpeningIssues(opening,'2026-12-25','2026-12-29'),[]);
 assert.equal(departmentOpeningIssues(opening,null,'2026-12-29').length,3);
 assert.equal(opening[0].quantity,3);
});

test('remaining-only row carries to tomorrow without creating a warehouse issue',()=>{
 const quantities=issueQuantities('', '8');
 const row={...quantities,issue_date:'2026-12-29',department:'الشاورما',material_name:'الغاز',unit:'لتر'};
 assert.equal(grossQuantity(row),0);
 assert.equal(row.issued_quantity,0);
 assert.equal(carriedMaterialRows([], [row],'2026-12-30','2026-12-30')[0].quantity,8);
 assert.equal(carriedMaterialRows([], [row],'2026-12-29','2026-12-29').length,0);
});

test('department actual use reconciles opening plus new issues minus closing, including days without new issues',()=>{
 const dept='المشروبات الساخنه';
 const norm=(department,name,qty,unit)=>({key:department+'|'+name+'|'+unit,department,name,unit,amount:Number(qty)});
 const openings=[
  {department:dept,material_name:'بن مطحون',quantity:50,unit:'جرام',balance_date:'2026-12-23'},
  {department:dept,material_name:'شاي',quantity:500,unit:'جرام',balance_date:'2026-12-23'},
  {department:dept,material_name:'الغاز',quantity:3,unit:'لتر',balance_date:'2026-12-23'},
  {department:dept,material_name:'سكر',quantity:100,unit:'جرام',balance_date:'2026-12-23'},
  {department:dept,material_name:'مادة بلا جرد',quantity:30,unit:'جرام',balance_date:'2026-12-23'},
  ...seeds
 ];
 const count=(material_name,unit,issue_date,gross,remaining)=>({department:dept,material_name,unit,issue_date,...issueQuantities(gross,remaining)});
 const issues=[count('بن مطحون','جرام','2026-12-24',0,50), count('شاي','جرام','2026-12-24',0,330),count('الغاز','لتر','2026-12-24',0,6),count('سكر','جرام','2026-12-24',2000,50),count('شاي','جرام','2026-12-25',0,200)];
 const report=departmentActualUsage(issues,openings,'2026-12-24','2026-12-24',norm);
 const map=new Map(report.map(x=>[x.material_name,x]));
 assert.equal(map.get('بن مطحون').issued_quantity,0);
 assert.equal(map.get('شاي').issued_quantity,170);
 assert.equal(map.get('سكر').issued_quantity,2050);
 assert.equal(map.get('الغاز').unexplained_quantity,3);
 assert.equal(map.get('الغاز').issued_quantity,0);
 assert.equal(map.get('مادة بلا جرد').unclosed,true);
 assert.equal(map.get('مادة بلا جرد').issued_quantity,0);
 assert.equal(report.length,5);
 const following=departmentActualUsage(issues,openings,'2026-12-25','2026-12-25',norm);
 assert.equal(following.find(x=>x.material_name==='شاي').issued_quantity,130);
 const month=departmentActualUsage(issues,openings,'2026-12-01','2026-12-31',norm);
 assert.equal(month.filter(x=>x.material_name==='شاي').reduce((n,x)=>n+x.issued_quantity,0),300);
});

test('falafel sold pieces use prepared taamiya; raw production standards remain separate',()=>{
 const sale=(product_name,quantity)=>({department:'الفلافل',product_name,quantity,source_kind:'manual'});
 const sales=[sale('طعمية (حبة)',10),sale('فلافل  دبل',20),sale('فلافل ماكس',6),sale('بيض بدون فلافل',7)];
 const raw=(name)=>sales.reduce((total,row)=>total+(getFalafelStandard(row)?.materials.find(m=>m.material_name===name)?.standard_quantity||0)*row.quantity,0);
 assert.equal(getFalafelStandard(sale('بيض بدون فلافل',7)),undefined);
 const pieces=raw('طعمية');
 assert.equal(pieces,140);
 assert.equal(raw('دال'),0);
 assert.equal(raw('حمص'),0);
 assert.deepEqual(taamiyaRawRequirements(pieces),[{material_name:'دال',standard_quantity:490,standard_unit:'جرام'},{material_name:'حمص',standard_quantity:910,standard_unit:'جرام'}]);
 assert.equal(taamiyaRawRequirements(1)[0].standard_quantity,3.5);
 assert.equal(isTaamiyaProductionProduct('الطعميه','طعمية'),true);
 assert.equal(isTaamiyaProductionProduct('الفلافل','طعمية (حبة)'),false);
 assert.equal(canonicalTaamiyaRawName('الطعميه','الدال'),'دال');
});

test('new-entry date stays inside the selected day, month or date range',()=>{
 const today='2026-12-29',p=makeManufacturingPeriod(today);
 assert.equal(manufacturingEntryDate({...p,day:'2026-12-24'},today),'2026-12-24');
 assert.equal(manufacturingEntryDate({...p,mode:'month',month:'2026-11'},today),'2026-11-30');
 assert.equal(manufacturingEntryDate({...p,mode:'range',from:'2026-12-20',to:'2026-12-24'},today),'2026-12-24');
 assert.equal(manufacturingEntryDate({...p,mode:'month',month:'2026-12'},today),today);
 assert.equal(manufacturingEntryDate({...p,mode:'all'},today),today);
 assert.equal(manufacturingEntryDate({...p,mode:'range',from:'2027-01-01',to:'2027-01-04'},today),'2027-01-01');
});

test('warehouse counts new issues even when department closing exceeds new issue',()=>{const [day]=warehouseHistory([], [{issue_date:'2026-12-25',department:'الشاورما',material_name:'صدور دجاج',unit:'جرام',issued_quantity:0,entered_gross_quantity:5250,remaining_quantity:5900}],seeds,'2026-12-25','2026-12-25');assert.equal(day.items[1].issued,5250);assert.equal(day.items[1].closing,14750);});

test('raw transfer reduces source available stock, increases destination, does not count as new warehouse issue or sales',()=>{
 const norm=(department,name,quantity,unit)=>({key:department+'|'+name+'|'+unit,department,name,amount:Number(quantity),unit});
 const seeds=[{department:'A',material_name:'دجاج',unit:'حبة',balance_date:'2026-12-23',quantity:10}];
 const issues=[{department:'A',material_name:'دجاج',unit:'حبة',issue_date:'2026-12-24',entered_gross_quantity:0,remaining_quantity:5},{department:'B',material_name:'دجاج',unit:'حبة',issue_date:'2026-12-24',entered_gross_quantity:0,remaining_quantity:2}];
 const transfers=[{kind:'transfer',item_kind:'raw',source_department:'A',target_department:'B',item_name:'دجاج',unit:'حبة',quantity:3,movement_date:'2026-12-24'}];
 const rows=departmentActualUsage(issues,seeds,'2026-12-24','2026-12-24',norm,transfers);
 assert.equal(rows.find(r=>r.department==='A').issued_quantity,2);
 assert.equal(rows.find(r=>r.department==='B').issued_quantity,1);
 assert.equal(rows.reduce((n,r)=>n+r.new_quantity,0),0);
});


test('bread purchases are automatically counted in bags, without overriding the closing count',()=>{
 const stock=[{balance_date:'2027-01-01',department:'المخزون',material_name:'الخبز العيش',quantity:47,unit:'كيس'}];
 const purchases=[{purchase_date:'2027-01-01',quantity:220},{purchase_date:'2027-01-02',quantity:15},{purchase_date:'2027-01-03',quantity:20}];
 const issues=[{issue_date:'2027-01-02',department:'الخبز',material_name:'خبز عيش',entered_gross_quantity:10,remaining_quantity:3,unit:'كيس',inventory_item_code:'1604095'}];
 const saved=[{report_date:'2027-01-02',bread_purchases:999}];
 const rows=warehouseHistory(saved,issues,stock,'2027-01-01','2027-01-03',purchases);
 const get=d=>rows.find(r=>r.date===d).items.find(x=>x.key==='bread');
 assert.equal(get('2027-01-01').purchases,220);
 assert.equal(get('2027-01-01').closing,47);
 assert.equal(get('2027-01-02').opening,47);
 assert.equal(get('2027-01-02').purchases,15);
 assert.equal(get('2027-01-02').issued,10);
 assert.equal(get('2027-01-02').closing,52);
 assert.equal(get('2027-01-03').closing,72);
 assert.equal(warehouseMaterial('خبز عربي','حبة',10),null);
 assert.equal(warehouseMaterial('خبز عيش','حبة',10),null);
});
