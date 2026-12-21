// Gera PDF (canvas -> jsPDF) e PPTX (pptxgenjs, módulo export-pptx.js) a partir do book.
import { jsPDF } from 'jspdf';
import { buildSlides } from './slides.js';
import { slideToCanvas } from './render-canvas.js';
import { makeEnv, pptxResolver } from './assets.js';

export const nomeArquivo = (book, ext) => {
  const p = book.part1 || {};
  return `Book Descarte - ${p.cd || 'CD'} ${p.filial || ''} - OE ${p.oe || 's-n'}${book.status === 'completo' ? '' : ' (previa)'}.${ext}`.replace(/[\\/:*?"<>|]/g, '-');
};

export async function exportPdf(book, onProgress = () => {}) {
  const slides = buildSlides(book);
  const env = makeEnv(book.id);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1280, 720], compress: true, hotfixes: ['px_scaling'] });
  for (let i = 0; i < slides.length; i++) {
    onProgress(i + 1, slides.length);
    const c = await slideToCanvas(slides[i], env, 1600);
    env.release();
    if (i) doc.addPage([1280, 720], 'landscape');
    doc.addImage(c.toDataURL('image/jpeg', 0.82), 'JPEG', 0, 0, 1280, 720, undefined, 'FAST');
    await new Promise((r) => setTimeout(r)); // deixa a tela respirar
  }
  return doc.output('blob');
}

export async function exportPptxBook(book) {
  const { exportPptx } = await import('./export-pptx.js');
  return exportPptx(buildSlides(book), pptxResolver(book.id));
}
