import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {warehouseNumber,matchesFor,checkIssueLine,exportHeaders,exportRows,warehouseExcel,warehouseTSV,convertUnit} from '../src/warehouse-core.js';
import {departmentActualUsage,dailyOrderIssueTotals,carriedMaterialRows} from '../src/stocktake-balances.js';
import {parseWarehouseOCR} from '../src/warehouse-ocr.js';
const item=(id,name,dept='المضغوط',unit='حبة',aliases=[])=>({id,name,is_active:true,warehouse_issue_unit:unit,warehouse_aliases:aliases,warehouse_links:[{department:dept,material_name:name,unit,factor:1}]});
test('warehouse matches local aliases, omitted words, different order, section and units',()=>{
 const items=[item('a','مرقة ماجي'),item('b','بطاط مشكل فرن','المشكلات والملوخية','كيلو'),item('c','كوسة مشكل عادي','المشكلات والملوخية','كيلو'),item('d','زيت','المضغوط','لتر',['زيت نباتي']),item('e','ماجي','الشوايه','كيلو')];
 assert.equal(matchesFor('ماجي',items,'المضغوط','حبة')[0].item.id,'a');
 assert.equal(matchesFor('فرن بطاط',items,'المشكلات والملوخية','كيلو')[0].item.id,'b');
 assert.equal(matchesFor('كوسه عادي',items,'المشكلات والملوخية','كيلو')[0].item.id,'c');
 assert.equal(matchesFor('زيت نباتي',items,'المضغوط','لتر')[0].item.id,'d');
 assert.equal(matchesFor('مرقة',items,'المضغوط','حبة',[{item_id:'a',department:'المضغوط',alias:'مرقة'}])[0].item.id,'a');
});
test('fractions, Arabic decimals, blanks and custom conversion',()=>{
 assert.equal(warehouseNumber('١٢٫٥'),12.5);assert.equal(warehouseNumber('٢ ١/٢'),2.5);assert.equal(warehouseNumber('1½'),1.5);assert.equal(warehouseNumber(''),null);assert.equal(warehouseNumber('٠'),0);assert.equal(warehouseNumber('مبهم'),null);
 assert.equal(convertUnit('كرتون','حبة',{small_unit:'حبة',large_unit:'كرتون',conversion_factor:24}),24);
 const i=item('a','توابل');const l={item_id:i.id,unit:'حبة',quantity:'',remaining:'',confirmed:true};
 assert.ok(checkIssueLine(l,[i],'المضغوط').errors.includes('المصروف غير مؤكد'));assert.deepEqual(checkIssueLine({...l,quantity:'0'},[i],'المضغوط').errors,[]);
});
test('approved issues aggregate, latest confirmed closing replaces previous snapshot, blank not zero',()=>{
 const a={id:'a',issue_date:'2026-12-30',department:'المضغوط',material_name:'رز',unit:'كيلو',source_order_id:'one',entered_gross_quantity:5,remaining_quantity:2,recorded_at:'2026-12-30T10:00:00Z'};
 const b={...a,id:'b',source_order_id:'two',entered_gross_quantity:3,remaining_quantity:1,recorded_at:'2026-12-30T12:00:00Z'};
 const c={...a,id:'c',source_order_id:'three',entered_gross_quantity:1,remaining_quantity:null,recorded_at:'2026-12-30T13:00:00Z'};
 const norm=(department,name,amount,unit)=>({key:[department,name,unit].join('|'),department,name,unit,amount:Number(amount)});
 const result=departmentActualUsage([a,b,c],[],'2026-12-30','2026-12-30',norm);
 assert.equal(result[0].issued_quantity,8);assert.equal(result[0].remaining_quantity,1);
 const total=dailyOrderIssueTotals([a,b,c])[0];assert.equal(total.gross,9);assert.equal(total.remaining,1);assert.equal(total.orders.size,3);
 assert.equal(carriedMaterialRows([], [a,b,c], '2026-12-30','2026-12-31')[0].quantity,1);
 // No confirmed stock count: carry stock, do not invent consumption.
 const unknown=departmentActualUsage([c],[],'2026-12-30','2026-12-30',norm)[0];assert.equal(unknown.unclosed,true);assert.equal(unknown.issued_quantity,0);
});
test('Excel exports exactly 16 columns, fixed order, string codes and blank cells',()=>{
 const lines=[{id:'1',barcode:'000123',item_code:'001',catalog_name:'رز',brand:'',quantity:'3',unit:'كيلو',pack:'',unit_price:'10',discount:'2',remaining:'999',expiry:'',notes:''}];
 const rows=exportRows({},lines,'فرع','مستخدم');
 assert.equal(exportHeaders.length,16);assert.equal(rows[0].length,16);
 assert.deepEqual(rows[0].slice(0,12),[1,'000123','001','رز','',3,'كيلو','',10,2,28,'']);
 assert.equal(warehouseTSV(rows,false).split('\t').length,16);
 const xml=strFromU8(unzipSync(warehouseExcel(rows))['xl/worksheets/sheet1.xml']);
 assert.ok(xml.includes('t="inlineStr"><is><t xml:space="preserve">000123'));
 assert.equal((xml.match(/<c r=/g)||[]).length,32);
});
test('OCR groups exact grid positions; missing and low-confidence quantities remain blank',()=>{
 const w=(text,x,y,confidence=95)=>({text,confidence,bbox:{x0:x-25,x1:x+25,y0:y-10,y1:y+10}});
 const words=[w('الصنف',700,50),w('الوحدة',500,50),w('المصروف',300,50),w('المتبقي',100,50),w('ماجي',700,100),w('حبة',500,100),w('١٢',300,100),w('زيت',700,150),w('لتر',500,150),w('٦',300,150,40),w('٢',100,150)];
 const data={text:'التاريخ: 30/12/2026\nرقم الأمر: A-1',confidence:85,blocks:[{paragraphs:[{lines:[{words}]}]}]};
 const r=parseWarehouseOCR(data);assert.equal(r.date,'2026-12-30');assert.equal(r.lines[0].quantity,'12');assert.equal(r.lines[0].remaining,'');assert.equal(r.lines[1].quantity,'');assert.equal(r.lines[1].remaining,'2');
});
