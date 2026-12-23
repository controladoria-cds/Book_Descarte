// Leitura de PDFs no navegador (pdf.js): páginas -> JPEG, e checklist HashData -> campos + fotos.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MAX = 1800; // lado maior das imagens guardadas
const toBlob = (canvas, q = 0.85) => new Promise((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error('Imagem grande demais para comprimir'))), 'image/jpeg', q));

async function open(file) {
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

/** Cada página do PDF vira um JPEG (documentos: DCPOA, MTR, relatórios WMS...). */
export async function renderPdfPages(file, onProgress = () => {}) {
  const pdf = await open(file);
  try { return await renderPaginas(pdf, onProgress); } finally { await pdf.loadingTask?.destroy?.(); }
}

async function renderPaginas(pdf, onProgress) {
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    out.push(await renderPagina(page));
    page.cleanup();
    onProgress(i, pdf.numPages);
  }
  return out;
}

async function renderPagina(page) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, MAX / Math.max(base.width, base.height));
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.round(vp.width);
  c.height = Math.round(vp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return { blob: await toBlob(c), w: c.width, h: c.height };
}

/** Para a importação em lote: cada página com imagem inteira, texto e fotos embutidas (sem logos repetidos). */
export async function lerPaginas(file, onProgress = () => {}) {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return [{ arquivo: file.name, n: 1, texto: '', fotos: [], ...(await compressImage(file)) }];
  const pdf = await open(file);
  try {
    const out = [];
    const vistas = new Map(); // impressão digital -> quantas páginas
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const texto = (await page.getTextContent()).items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
      const inteira = await renderPagina(page);
      const fotos = [];
      if (texto.length >= 40) { // página escaneada não tem foto separada: vale a página inteira
        for (const im of await pageImages(page, 300)) { // fotos de laudo costumam ter ~360 px
          if (im.width / im.height > 3 || im.height / im.width > 3) continue; // faixa de cabeçalho/rodapé
          const jpg = await imageToBlob(im);
          const fp = `${jpg.w}x${jpg.h}:${jpg.blob.size}`; // logo repetido gera sempre o mesmo JPEG
          vistas.set(fp, (vistas.get(fp) || 0) + 1);
          fotos.push({ fp, ...jpg });
        }
      }
      out.push({ arquivo: file.name, n: i, texto, fotos, ...inteira });
      page.cleanup();
      onProgress(i, pdf.numPages);
    }
    out.forEach((p) => { p.fotos = p.fotos.filter((f) => vistas.get(f.fp) < 3); });
    return out;
  } finally { await pdf.loadingTask?.destroy?.(); }
}

/** Imagem solta -> JPEG reduzido (respeita rotação EXIF). */
export async function compressImage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return { blob: await toBlob(c), w: c.width, h: c.height };
}

/** PDF ou imagens -> lista de {blob,w,h}. */
export async function fileToImages(file, onProgress) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    ? renderPdfPages(file, onProgress)
    : [await compressImage(file)];
}

// ---- Checklist HashData ------------------------------------------------

async function pageLines(page) {
  // ordem do fluxo do PDF (pergunta, depois as linhas da resposta); agrupa itens de mesma linha
  const tc = await page.getTextContent();
  const lines = [];
  let lastY = null;
  for (const it of tc.items) {
    if (!it.str.trim()) continue;
    const y = it.transform[5];
    const left = it.transform[4] < 230;
    const last = lines[lines.length - 1];
    if (last && last.left === left && Math.abs(y - lastY) < 2) last.text += ` ${it.str.trim()}`;
    else lines.push({ left, text: it.str.trim() });
    lastY = y;
  }
  return lines;
}

async function pageImages(page, min = 400) {
  const ops = await page.getOperatorList();
  const found = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    if (fn !== pdfjs.OPS.paintImageXObject && fn !== pdfjs.OPS.paintInlineImageXObject) continue;
    const arg = ops.argsArray[i][0];
    const img = typeof arg === 'string'
      ? await new Promise((res) => {
          const st = arg.startsWith('g_') ? page.commonObjs : page.objs; // g_ = objeto compartilhado
          st.has(arg) ? res(st.get(arg)) : st.get(arg, res);
        })
      : arg;
    if (!img || (img.width || 0) < min) continue; // ignora logos
    found.push(img);
  }
  return found;
}

async function imageToBlob(img) {
  let c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  let ctx = c.getContext('2d');
  if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
  else {
    const n = img.width * img.height;
    const rgba = new Uint8ClampedArray(n * 4);
    const d = img.data;
    if (d.length === n * 4) rgba.set(d);
    else if (d.length === n * 3) for (let i = 0, j = 0; i < n; i++) { rgba[j++] = d[i * 3]; rgba[j++] = d[i * 3 + 1]; rgba[j++] = d[i * 3 + 2]; rgba[j++] = 255; }
    else for (let i = 0; i < n; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = d[i]; rgba[i * 4 + 3] = 255; }
    ctx.putImageData(new ImageData(rgba, img.width, img.height), 0, 0);
  }
  // foto de celular vem enorme: reduz como as demais, para salvar rápido
  const k = MAX / Math.max(c.width, c.height);
  if (k < 1) {
    const m = document.createElement('canvas');
    m.width = Math.round(c.width * k);
    m.height = Math.round(c.height * k);
    ctx = m.getContext('2d');
    ctx.drawImage(c, 0, 0, m.width, m.height);
    c = m;
  }
  return { blob: await toBlob(c), w: c.width, h: c.height };
}

// impressão digital barata: a mesma foto aparece em 2 páginas quando cruza o limite
function fingerprint(img) {
  const d = img.data;
  if (img.ref) return `${img.width}x${img.height}:ref${img.ref}`; // objeto do PDF (xref): igual entre páginas
  if (!d) return Symbol('sem-ref'); // sem identificador confiável: não deduplica
  let h = 0;
  const step = Math.max(1, Math.floor(d.length / 4096));
  for (let i = 0; i < d.length; i += step) h = (h * 31 + d[i]) | 0;
  return `${img.width}x${img.height}:${h}`;
}

/**
 * Extrai do PDF do checklist: perguntas/respostas e fotos por pergunta.
 * @returns {{perguntas:{n:number,titulo:string,resposta:string,fotos:{blob,w,h}[]}[]}}
 */
export async function parseChecklistPdf(file, onProgress = () => {}) {
  const pdf = await open(file);
  try { return await lerChecklist(pdf, onProgress); } finally { await pdf.loadingTask?.destroy?.(); }
}

async function lerChecklist(pdf, onProgress) {
  const lines = [];
  const imgs = [];
  const seen = new Set();
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    lines.push(...(await pageLines(page)));
    for (const im of await pageImages(page)) {
      const fp = fingerprint(im);
      if (seen.has(fp)) continue;
      seen.add(fp);
      imgs.push(await imageToBlob(im));
    }
    page.cleanup();
    onProgress(i, pdf.numPages);
  }

  const perguntas = [];
  let cur = null;
  for (const l of lines) {
    const m = l.left && l.text.match(/^(\d+)\.\s+(.*)$/);
    if (m) {
      cur = { n: +m[1], titulo: m[2].replace(/:$/, ''), resposta: '', fotos: [] };
      perguntas.push(cur);
    } else if (cur && !l.left && !/^\d+\s*\/\s*\d+$/.test(l.text)) {
      cur.resposta += (cur.resposta ? '\n' : '') + l.text;
    }
  }
  // fotos: ordem do PDF = ordem das perguntas com "N imagens"
  let k = 0;
  for (const p of perguntas) {
    const m = p.resposta.match(/^(\d+)\s+imagens?/i);
    if (!m) continue;
    p.fotos = imgs.slice(k, k + +m[1]);
    k += +m[1];
    p.resposta = p.resposta.replace(/^\d+\s+imagens?\s*/i, '').trim();
  }
  return { perguntas, totalFotos: imgs.length };
}

const val = (ps, re) => ps.find((p) => re.test(p.titulo))?.resposta || '';

/** Campos do book a partir das perguntas do checklist. */
export function camposDoChecklist(perguntas) {
  const dt = val(perguntas, /data do carregamento/i); // 28/09/2026, 12:50
  return {
    data: dt.split(',')[0].trim(),
    conferente: val(perguntas, /conferente/i),
    oe: val(perguntas, /\bOE\b/i).replace(/\D/g, ''),
    nncs: val(perguntas, /NNC/i).split('\n').map((s) => s.trim()).filter(Boolean),
    obs: val(perguntas, /observa/i),
    carga: (val(perguntas, /observa/i).match(/carga\s+(\d+)/i) || [])[1] || '',
  };
}
