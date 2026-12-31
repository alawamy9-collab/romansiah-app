import {warehouseNumber,warehouseKey,numberText,WAREHOUSE_DEPARTMENTS} from './warehouse-core.js';
const center=w=>(w.bbox.x0+w.bbox.x1)/2;
function collectWords(data){return (data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>(p.lines||[]).flatMap(l=>l.words||[]))).filter(w=>w.text?.trim()&&w.bbox)}
export function groupOCRWords(words){
 const byY=[...words].sort((a,b)=>(a.bbox.y0+a.bbox.y1)-(b.bbox.y0+b.bbox.y1)),rows=[];
 for(const w of byY){const y=(w.bbox.y0+w.bbox.y1)/2,h=w.bbox.y1-w.bbox.y0;let row=rows.find(r=>Math.abs(r.y-y)<Math.max(5,Math.min(h,r.h)*.55));if(!row){row={y,h,words:[]};rows.push(row)}row.words.push(w);row.y=row.words.reduce((n,v)=>n+(v.bbox.y0+v.bbox.y1)/2,0)/row.words.length;}
 return rows.sort((a,b)=>a.y-b.y).map(r=>({...r,words:r.words.sort((a,b)=>center(b)-center(a))}));
}
const headerType=text=>{const k=warehouseKey(text);if(/^(?:اسم|الصنف|صنف|البيان|الماده|المادهالاوليه)$/.test(k))return 'name';if(/^(?:الوحده|وحده)$/.test(k))return 'unit';if(/^(?:المصروفه|المصروف|صرف|المنصرفه|المنصرف|الكميه)$/.test(k))return 'quantity';if(/^(?:المتبقيه|المتبقي|متبقي|الباقي|الرصيد)$/.test(k))return 'remaining';return ''};
const readText=ws=>ws.map(w=>w.text).join(' ').trim();
export function parseWarehouseOCR(data){
 const rows=groupOCRWords(collectWords(data)),text=numberText(data.text||'').replace(/(?<=\d)\[\](?=\d)/g,'/');
 const dateMatch=text.match(/(?:التاريخ|تاريخ)\s*[:：]?\s*(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/);
 let date='';
 if(dateMatch){let [,a,b,c]=dateMatch;if(a.length!==4&&c.length===4)[a,c]=[c,a];if(a.length===4&&+b>=1&&+b<=12&&+c>=1&&+c<=31){const iso=a+'-'+b.padStart(2,'0')+'-'+c.padStart(2,'0');const d=new Date(iso+'T00:00:00Z');if(!isNaN(d)&&d.toISOString().slice(0,10)===iso)date=iso}}
 const doc=text.match(/(?:رقم\s*(?:امر|أمر|المستند|الصرف|النقل)|رقم\s*[:：])\s*[:：]?\s*([A-Za-z0-9/-]{1,40})/)?.[1]||'';
 const dk=warehouseKey(text);const department=WAREHOUSE_DEPARTMENTS.find(d=>dk.includes('القسم '+warehouseKey(d))||dk.includes('الى '+warehouseKey(d)))||'';
 const branch=text.match(/(?:الفرع|فرع)\s*[:：]\s*([^\n]+)/)?.[1]?.trim()||'';
 let headerIndex=-1,columns=[];
 for(let i=0;i<rows.length;i++){
  const cols=rows[i].words.map(w=>({type:headerType(w.text),x:center(w),text:w.text})).filter(w=>w.type);
  const unique=new Map();
  for(const c of cols){if(c.type==='name'&&warehouseKey(c.text)==='اسم'&&cols.some(x=>x.type==='name'&&warehouseKey(x.text)!=='اسم'))continue;if(c.type==='quantity'&&warehouseKey(c.text)==='الكميه'&&cols.some(x=>x.type==='quantity'&&warehouseKey(x.text)!=='الكميه'))continue;unique.set(c.type,c)}
  if(unique.has('name')&&unique.has('quantity')&&unique.size>=2){headerIndex=i;columns=[...unique.values()];break}
 }
 const extracted=[];
 if(headerIndex>=0){
  for(const row of rows.slice(headerIndex+1)){
   if(/^(?:الاجمالي|المجموع|توقيع|الملاحظات)/.test(warehouseKey(readText(row.words))))continue;
   const cells={name:[],unit:[],quantity:[],remaining:[]};
   for(const w of row.words){const sorted=columns.map(c=>({...c,distance:Math.abs(c.x-center(w))})).sort((a,b)=>a.distance-b.distance);if(sorted[0])cells[sorted[0].type].push(w)}
   const name=readText(cells.name);if(!name||!/[\p{L}]/u.test(name))continue;
   const notes=[];function numericCell(key){const raw=readText(cells[key]);if(!raw)return '';const parsed=warehouseNumber(raw);
    if(parsed===null||cells[key].some(w=>w.confidence<60)){notes.push((key==='quantity'?'المصروف':'المتبقي')+' غير واضح: '+raw);return ''}return String(parsed)}
   const quantity=numericCell('quantity'),remaining=numericCell('remaining'),unit=readText(cells.unit);
   if(cells.name.some(w=>w.confidence<60))notes.push('اسم الصنف غير واضح');
   extracted.push({read_name:name,unit,quantity,remaining,ocr_warning:notes.join('؛ ')||(!quantity?'تأكد من الكمية المصروفة':'راجع الكميات والاسم من الصورة')});
  }
 }
 if(!extracted.length){
  // No reliable header geometry: retain original lines for review; do not infer
  // a numeric column or turn blanks into zero.
  const lines=(data.text||'').split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&/[\p{L}]/u.test(x)&&!/^(?:التاريخ|رقم|الفرع|القسم|المجموع|الاجمالي|توقيع|اسم الصنف)/.test(warehouseKey(x)));
  for(const line of lines.slice(0,100))extracted.push({read_name:line,unit:'',quantity:'',remaining:'',ocr_warning:'لم تُحدد الأعمدة بثقة؛ راجع الصورة وأدخل الكمية والوحدة'});
 }
 return {date,document_number:doc,department,branch,lines:extracted.slice(0,500),headerFound:headerIndex>=0,text:data.text||'',confidence:data.confidence??0};
}
async function rasterize(url,angle,enhance=false){
 const img=new Image();img.src=url;await img.decode();
 const scale=Math.min(2,2400/Math.max(img.width,img.height)),w=Math.round(img.width*scale),h=Math.round(img.height*scale),r=angle*Math.PI/180;
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(Math.abs(w*Math.cos(r))+Math.abs(h*Math.sin(r)));canvas.height=Math.ceil(Math.abs(w*Math.sin(r))+Math.abs(h*Math.cos(r)));
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(r);ctx.drawImage(img,-w/2,-h/2,w,h);
 // Remove long horizontal/vertical table rules from the OCR copy only.
 // This prevents the recognizer from treating a grid as text; the original is untouched.
 const W=canvas.width,H=canvas.height,pixels=ctx.getImageData(0,0,W,H),src=pixels.data,mask=new Uint8Array(W*H);
 const dark=(x,y)=>{const i=(y*W+x)*4;return (src[i]+src[i+1]+src[i+2])/3<125};
 for(let y=0;y<H;y++){let start=-1;for(let x=0;x<=W;x++){if(x<W&&dark(x,y)){if(start<0)start=x;}else if(start>=0){if(x-start>=W*.32)for(let k=start;k<x;k++)for(let a=-1;a<=1;a++)if(y+a>=0&&y+a<H)mask[(y+a)*W+k]=1;start=-1;}}}
 for(let x=0;x<W;x++){let start=-1;for(let y=0;y<=H;y++){if(y<H&&dark(x,y)){if(start<0)start=y;}else if(start>=0){if(y-start>=H*.27)for(let k=start;k<y;k++)for(let a=-1;a<=1;a++)if(x+a>=0&&x+a<W)mask[k*W+x+a]=1;start=-1;}}}
 for(let i=0;i<mask.length;i++)if(mask[i]){src[i*4]=255;src[i*4+1]=255;src[i*4+2]=255;}
 if(enhance){
 const histogram=new Uint32Array(256);
 for(let i=0;i<src.length;i+=4)histogram[Math.round(.299*src[i]+.587*src[i+1]+.114*src[i+2])]++;
 let low=0,high=255,n=0;while(low<255&&(n+=histogram[low])<W*H*.02)low++;
 n=0;while(high>0&&(n+=histogram[high])<W*H*.02)high--;
 if(high-low>=25)for(let i=0;i<src.length;i+=4){const g=Math.round(.299*src[i]+.587*src[i+1]+.114*src[i+2]);const v=Math.max(0,Math.min(255,Math.round((g-low)*255/(high-low))));src[i]=src[i+1]=src[i+2]=v;}
 }
 ctx.putImageData(pixels,0,0);
 return canvas;
}
export async function readWarehouseImage(dataUrl,onProgress=()=>{},rotation=null){
 const {createWorker}=await import('tesseract.js');const base=new URL('./ocr/',document.baseURI).href;
 const worker=await createWorker(['ara','eng'],1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),workerBlobURL:false,logger:m=>onProgress(m.status==='recognizing text'?Math.round((m.progress||0)*100):null)});
 try{
  await worker.setParameters({tessedit_pageseg_mode:'6'});
  let best=null;
  for(const [angle,enhance] of (rotation===null?[0,180,90,270,-5,5,-2,2]:[rotation]).flatMap(a=>[[a,false],[a,true]])){
   const canvas=await rasterize(dataUrl,angle,enhance);
   const {data}=await worker.recognize(canvas,{}, {text:true,blocks:true});
   const parsed=parseWarehouseOCR(data);const valid=parsed.lines.filter(x=>x.quantity!=='').length;const score=(parsed.headerFound?50:0)+parsed.confidence+Math.min(valid,100)*2;
   if(!best||score>best.score)best={...parsed,angle,score};
   if(parsed.headerFound&&parsed.confidence>=85&&valid>=Math.max(1,Math.ceil(parsed.lines.length*.9)))break;
  }
  return best;
 }finally{await worker.terminate();}
}
