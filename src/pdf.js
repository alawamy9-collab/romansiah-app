import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function shareElementAsPdf(element, { filename = 'romansiah-report', title = 'تقرير الرومانسية' } = {}) {
  if (!element) throw new Error('لم يتم العثور على البيانات المطلوب حفظها');
  if (document.fonts?.ready) await document.fonts.ready;
  const hidden = [...element.querySelectorAll('.pdf-action,.stock-line-actions,.voice-button')];
  const previous = hidden.map(node => node.style.visibility);
  hidden.forEach(node => { node.style.visibility = 'hidden'; });
  let canvas;
  try { canvas = await html2canvas(element, {
    scale: Math.min(2, window.devicePixelRatio || 1.5),
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    windowWidth: Math.max(element.scrollWidth, document.documentElement.clientWidth),
  }); } finally { hidden.forEach((node, i) => { node.style.visibility = previous[i]; }); }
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
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, pageWidth, height * pageWidth / canvas.width, undefined, 'FAST');
    page += 1;
  }
  const safe = filename.replace(/[^a-zA-Z0-9_-]/g, '-');
  if (Capacitor.isNativePlatform()) {
    const data = pdf.output('datauristring').split(',')[1];
    const saved = await Filesystem.writeFile({
      path: safe + '-' + Date.now() + '.pdf',
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({ title, text: title, files: [saved.uri], dialogTitle: 'حفظ أو مشاركة ملف PDF' });
  } else {
    pdf.save(safe + '.pdf');
  }
}
