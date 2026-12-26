import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const localToday = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
};

export async function shareElementAsPdf(element, { filename = 'تقرير الرومانسية', title = 'تقرير الرومانسية' } = {}) {
  if (!element) throw new Error('لم يتم العثور على البيانات المطلوب حفظها');
  if (document.fonts?.ready) await document.fonts.ready;

  const date = localToday();
  const reportTitle = String(title || 'تقرير الرومانسية');
  const reportName = String(filename || reportTitle).normalize('NFC')
    .replace(/[^\\p{L}\\p{N}_-]+/gu, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'تقرير';
  const safe = reportName.endsWith(date) ? reportName : reportName + '-' + date;

  // Build a standalone printable report rather than capturing the app screen.
  const root = document.createElement('div');
  root.className = 'report-export-root';
  root.setAttribute('dir','rtl');
  root.style.cssText = 'position:fixed;left:-100000px;top:0;width:794px;padding:42px;background:#fff;color:#171717;direction:rtl;z-index:-1;font-family:Tahoma,Arial,sans-serif;box-sizing:border-box;';
  const style = document.createElement('style');
  style.textContent = `
    .report-export-root *{box-sizing:border-box!important;font-family:Tahoma,Arial,sans-serif!important;color:#171717!important;text-shadow:none!important}
    .report-export-root .report-export-header{border-bottom:3px solid #7b2430;padding:0 0 18px;margin:0 0 24px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px}
    .report-export-root .report-export-brand{font-size:25px;font-weight:900;color:#70202c!important}
    .report-export-root .report-export-title{font-size:19px;font-weight:900;margin-top:7px}
    .report-export-root .report-export-date{font-size:12px;color:#555!important;white-space:nowrap}
    .report-export-root .records,.report-export-root .daily-voucher,.report-export-root .stock-statement{background:#fff!important;border:1px solid #d7d7d7!important;border-radius:0!important;box-shadow:none!important;margin:0 0 15px!important;padding:12px!important;break-inside:avoid}
    .report-export-root .records-head,.report-export-root .daily-voucher-head{background:#f1f1f1!important;border:0!important;border-bottom:1px solid #bbb!important;border-radius:0!important;padding:10px!important;margin:0 0 9px!important}
    .report-export-root .stock-statement-head,.report-export-root .voucher-table-head{background:#eee!important;border-radius:0!important;font-weight:800!important}
    .report-export-root .stock-line-summary,.report-export-root .voucher-table-row{border-bottom:1px solid #ddd!important;padding:8px 5px!important;min-height:35px}
    .report-export-root table{width:100%!important;border-collapse:collapse!important}
    .report-export-root th,.report-export-root td{border:1px solid #ccc!important;padding:8px!important;text-align:right!important}
    .report-export-root button,.report-export-root input,.report-export-root select,.report-export-root textarea,.report-export-root .pdf-action,.report-export-root .pdf-only-hide,.report-export-root .stock-line-actions,.report-export-root .voucher-line-actions{display:none!important}
    .report-export-root .empty{padding:22px;text-align:center;border:1px dashed #bbb}
    .report-export-root .entered-mark,.report-export-root .purchased-mark{font-size:10px;font-style:normal;font-weight:800}
  `;
  root.appendChild(style);
  const header = document.createElement('header');
  header.className = 'report-export-header';
  const heading = document.createElement('div');
  const brand = document.createElement('div');
  brand.className = 'report-export-brand';
  brand.textContent = 'الرومانسية';
  const h = document.createElement('div');
  h.className = 'report-export-title';
  h.textContent = reportTitle;
  heading.append(brand,h);
  const stamp = document.createElement('div');
  stamp.className = 'report-export-date';
  stamp.textContent = 'تاريخ التقرير: ' + date;
  header.append(heading,stamp);
  root.appendChild(header);

  const report = element.cloneNode(true);
  report.querySelectorAll('button,input,select,textarea,.pdf-action,.pdf-only-hide,.stock-line-actions,.voucher-line-actions').forEach(node=>node.remove());
  report.querySelectorAll('[contenteditable="true"]').forEach(node=>node.removeAttribute('contenteditable'));
  root.appendChild(report);
  document.body.appendChild(root);

  let canvas;
  try {
    canvas = await html2canvas(root, {
      scale: Math.min(2, window.devicePixelRatio || 1.5),
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: 900,
      scrollX: 0,
      scrollY: 0,
    });
  } finally {
    root.remove();
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = 190;
  const maxPageHeight = 277;
  const sliceHeight = Math.max(1, Math.floor(canvas.width * maxPageHeight / pageWidth));
  let page = 0;
  for (let y = 0; y < canvas.height; y += sliceHeight) {
    const height = Math.min(sliceHeight, canvas.height - y);
    const part = document.createElement('canvas');
    part.width = canvas.width;
    part.height = height;
    part.getContext('2d').drawImage(canvas, 0, y, canvas.width, height, 0, 0, canvas.width, height);
    if (page > 0) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.94), 'JPEG', 10, 10, pageWidth, height * pageWidth / canvas.width, undefined, 'FAST');
    page += 1;
  }

  if (Capacitor.isNativePlatform()) {
    const data = pdf.output('datauristring').split(',')[1];
    const saved = await Filesystem.writeFile({
      path: safe + '.pdf',
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({ title: reportTitle + ' · ' + date, text: reportTitle + ' · ' + date, files: [saved.uri], dialogTitle: 'حفظ أو مشاركة ملف PDF' });
  } else {
    pdf.save(safe + '.pdf');
  }
}
