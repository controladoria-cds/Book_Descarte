// Exporta o modelo neutro de buildSlides() para PPTX nativo (texto editável). Base 1280x720 px.
import PptxGenJS from 'pptxgenjs';

const IN = (px) => px / 96;
const ORANGE = 'F39200';
const RED = 'FF0000';
const GRAY = '3A3A3A';
const FONT = 'Century Gothic';
const TFONT = 'Calibri';
const fmt = (v) => (Number.isFinite(+v) ? (+v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
const pt = (px) => px * 0.75;
const strip = (d) => d.replace(/^data:/, '');

// Fundos: usa assets={cover,content} (dataUrls) se vier; senão fetch (browser) ou fs (Node).
async function loadBg(name, assets) {
  const key = name.startsWith('cover') ? 'cover' : 'content';
  if (assets && assets[key]) return assets[key];
  const proc = globalThis.process;
  if (proc && proc.versions && proc.versions.node) {
    const mod = 'node:fs/promises';
    const fs = await import(/* @vite-ignore */ mod);
    const buf = await fs.readFile(`${proc.cwd()}/public/assets/${name}`);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  }
  const blob = await (await fetch(`./assets/${name}`)).blob();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

const box = (x, y, w, h) => ({ x: IN(x), y: IN(y), w: IN(w), h: IN(h) });
const TXT = { margin: 0, fit: 'none', valign: 'top' };

function titlePill(s, title) {
  let fs = 22;
  const textW = (f) => title.length * 12.8 * (f / 22);
  while (textW(fs) + 60 > 1090 && fs > 12) fs -= 1;
  const w = textW(fs) + 60;
  s.addShape('roundRect', { ...box(27, 26, w, 54), fill: { color: 'FFFFFF' }, line: { color: 'D9D9D9', width: 3 }, rectRadius: 0.27 });
  s.addText(title, { ...box(47, 26, w - 30, 54), ...TXT, valign: 'middle', fontFace: FONT, bold: true, fontSize: pt(fs), color: ORANGE, wrap: false });
}
function pageNum(s, n) {
  s.addText(String(n), { ...box(590, 670, 100, 34), ...TXT, align: 'center', valign: 'middle', fontFace: 'Arial', bold: true, fontSize: pt(22), color: ORANGE });
}
const redRuns = (text, base) =>
  text.split(/(DESCARACTERIZADOS|PRODUTOS)/).filter(Boolean).map((t) => ({
    text: t,
    options: /^(DESCARACTERIZADOS|PRODUTOS)$/.test(t) ? { ...base, color: 'C00000', bold: true } : base,
  }));

function cover(s, d) {
  s.addText(d.filial || '', { ...box(560, 88, 688, 44), ...TXT, align: 'right', valign: 'middle', fontFace: FONT, bold: true, fontSize: pt(28), color: ORANGE });
  s.addText('Descarte de Produtos\nImpróprios para Consumo', { ...box(240, 495, 800, 140), ...TXT, align: 'center', valign: 'middle', fontFace: FONT, bold: true, fontSize: pt(50), color: 'F68B33' });
  s.addShape('line', { x: IN(417), y: IN(635), w: IN(452), h: 0, line: { color: '7F7F7F', width: 2.5 } });
  s.addText(d.data || '', { ...box(417, 645, 458, 36), ...TXT, align: 'right', valign: 'middle', fontFace: FONT, fontSize: pt(24), color: '7F7F7F' });
}

function checklist(s, d) {
  const items = d.items || [];
  const lines = (t, fs) => Math.max(1, Math.ceil(t.length / (990 / (fs * 0.58))));
  let fs = 22;
  const tot = (f) => items.reduce((a, t) => a + lines(t, f) * f * 1.32, 0) + 16 * (items.length - 1);
  while (tot(fs) > 575 && fs > 12) fs -= 1;
  const lh = fs * 1.32;
  let y = 98;
  items.forEach((t, i) => {
    const h = lines(t, fs) * lh;
    s.addText(String(d.start + i), { ...box(22, y + 6, 36, 34), ...TXT, align: 'center', valign: 'middle', fontFace: FONT, fontSize: pt(22), color: '000000' });
    s.addShape('rect', { ...box(60, y + 2, 66, 48), fill: { color: 'FFFFFF' }, line: { color: '000000', width: 1.5 } });
    s.addShape('custGeom', {
      ...box(72, y + 12, 44, 28), fill: { color: '000000' }, line: { color: '000000', width: 0.5 },
      points: [
        { x: 0, y: IN(15), moveTo: true }, { x: IN(7), y: IN(8) }, { x: IN(14), y: IN(15) }, { x: IN(34), y: 0 },
        { x: IN(44), y: IN(7) }, { x: IN(14), y: IN(28) }, { close: true },
      ],
    });
    s.addText(redRuns(t, {}), { ...box(135, y, 990, h + 6), ...TXT, align: 'justify', fontFace: FONT, fontSize: pt(fs), color: '000000', lineSpacingMultiple: 1 });
    y += h + 16;
  });
}

async function images(s, d, resolveImage) {
  const list = d.images || [];
  const lines = d.caption ? d.caption.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 52)), 0) : 0;
  const capH = lines ? lines * 30 + 6 : 0;
  const top = 95;
  const bottom = lines ? 685 - capH - 6 : 650;
  const gap = 10;
  const cw = (1260 - gap * (list.length - 1)) / (list.length || 1);
  for (let i = 0; i < list.length; i++) {
    const im = await resolveImage(list[i].id);
    if (!im) continue;
    const ch = bottom - top;
    const k = Math.min(cw / im.w, ch / im.h);
    const w = im.w * k, h = im.h * k;
    s.addImage({ data: strip(im.dataUrl), ...box(10 + i * (cw + gap) + (cw - w) / 2, top + (ch - h) / 2, w, h) });
  }
  if (lines) {
    s.addText(d.caption, { ...box(140, 685 - capH, 1000, capH), ...TXT, align: 'center', valign: 'bottom', fontFace: TFONT, bold: true, fontSize: pt(24), color: '000000' });
  }
}

function message(s, d) {
  s.addText(d.text || '', { ...box(60, 200, 1160, 320), ...TXT, align: 'center', valign: 'middle', fontFace: FONT, bold: true, fontSize: pt(44), color: GRAY });
}

const B = { type: 'solid', pt: 1, color: '000000' };
const cell = (text, o = {}) => ({ text: String(text), options: { align: 'center', valign: 'middle', fontFace: TFONT, fontSize: 13.5, color: '000000', border: B, margin: 0, ...o } });
const hdr = (t, o) => cell(t, o);
const DIVH = (t) => hdr(t, { bold: true, color: RED });

function memorial(s, d) {
  s.addText('MEMÓRIA DE CÁLCULO', { ...box(137, 100, 1031, 50), ...TXT, align: 'center', valign: 'middle', fontFace: TFONT, bold: true, fontSize: pt(36), color: '000000' });
  for (const [x, w, lab, val] of [[137, 245, 'CARGA', d.carga], [473, 243, 'PLACA', d.placa]]) {
    s.addShape('rect', { ...box(x, 148, w, 26), fill: { color: 'FFFFFF' }, line: { color: '000000', width: 1 } });
    s.addText(lab, { ...box(x + 14, 148, 90, 26), ...TXT, valign: 'middle', fontFace: TFONT, fontSize: pt(18), color: '000000' });
    s.addText(String(val || ''), { ...box(x + 90, 148, w - 90, 26), ...TXT, valign: 'middle', fontFace: TFONT, fontSize: pt(18), color: '000000' });
  }
  const colW = [158, 179, 162, 174, 217, 141].map(IN);
  const t = d.top, r = d.real;
  s.addTable([
    ['PESO ABERTURA', 'PESO FECHAMENTO', 'PESO CARREGADO', 'PESO DE PALLETS', 'PESO BRUTO NF'].map((x) => hdr(x)).concat(DIVH('DIVERGÊNCIA KG')),
    [t.abertura, t.fechamento, t.carregado, t.pallets, t.nf, t.div].map((v) => cell(fmt(v))),
  ], { x: IN(137), y: IN(184), colW, rowH: [IN(26), IN(26)] });
  s.addTable([
    [{ text: 'DIVERGÊNCIA REAL', options: { ...cell('').options, colspan: 6, bold: true, fontSize: 16.5 } }],
    ['PESO ABERTURA', 'PESO FECHAMENTO', 'PESO CARREGADO', 'PESO PALLET/COMBO', 'PESO LÍQUIDO PEDIDOS'].map((x) => hdr(x)).concat(DIVH('DIVERGÊNCIA KG')),
    [r.abertura, r.fechamento, r.carregado, r.palletCombo, r.liqPedidos, r.div].map((v) => cell(fmt(v))),
  ], { x: IN(137), y: IN(244), colW, rowH: [IN(30), IN(26), IN(26)] });
  const base = { fontFace: TFONT, fontSize: 15 };
  s.addText([
    ...redRuns('O WYMS COMPARA PESO CARREGADO VS PESO BRUTO FATURADO, PARA OS PROCESSOS DE DESCARTE O PESO CARREGADO SERÁ SEMPRE O LÍQUIDO TENDO EM VISTA QUE OS PRODUTOS PRECISAM ESTAR DESCARACTERIZADOS.', base),
    { text: '\nMTR É GERADO CONFORME PESO LIQUIDO CARREGADO SEM OS PESOS DOS COMBOS E PALLETS.', options: { ...base, bold: true } },
  ], { ...box(137, 365, 1031, 90), ...TXT, align: 'center', color: '000000', lineSpacingMultiple: 1.1 });
  const rows = d.combos.rows, n = rows.length + 1;
  const rh = Math.min(25, (675 - 460 - 53) / n);
  const top = 675 - (53 + rh * n);
  s.addTable([
    [hdr('COMBO', { bold: true }), hdr('PESO COMBO (PLT+PAPELÃO)', { bold: true }), hdr('PESO LIQ', { bold: true }), hdr('PESO BRT', { bold: true })],
    ...rows.map((l) => [cell(l.combo), cell(fmtOr(l.pesoCombo)), cell(fmt(l.liq)), cell(fmt(l.brt))]),
    [cell('TOTAL', { bold: true }), cell(fmtOr(d.combos.total.pesoCombo), { bold: true }), cell(fmt(d.combos.total.liq), { bold: true }), cell(fmt(d.combos.total.brt), { bold: true })],
  ], { x: IN(874), y: IN(top), colW: [74, 146, 84, 85].map(IN), rowH: [IN(53), ...Array(n).fill(IN(rh))] });
}
// Peso de combo no modelo aparece sem zeros fixos (30,8 / 32); mantém 2 casas só se necessário.
function fmtOr(v) {
  return (+v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function pedidos(s, d) {
  s.addText('RESUMO PEDIDOS', { ...box(0, 150, 1280, 36), ...TXT, align: 'center', valign: 'middle', fontFace: TFONT, bold: true, fontSize: pt(24), color: '000000' });
  const f = { fontSize: 9, fontFace: TFONT, margin: [0, 0.03, 0, 0.03] };
  const c = (t, o = {}) => cell(t, { ...f, ...o });
  const rows = d.rows || [];
  const body = rows.map((r) => [
    c(r.pedido, { bold: true }), c(r.nf, { bold: true }), c(r.motivo || ''),
    c(fmt(r.peso), { bold: true, align: 'right' }), c('R$', { bold: true, align: 'left' }), c(fmt(r.valor), { bold: true, align: 'right' }),
  ]);
  const rh = 20;
  s.addTable([
    [c('PEDIDO', { bold: true }), c('NOTA FISCAL', { bold: true }), c('MOTIVO', { bold: true }), c('PESO', { bold: true }), c('VALOR', { bold: true, colspan: 2 })],
    ...body,
    ...(d.ultima === false ? [] : [[c('Total Geral', { colspan: 3 }), c(fmt(d.totalPeso), { bold: true, align: 'right' }), c('R$', { bold: true, align: 'left' }), c(fmt(d.totalValor), { bold: true, align: 'right' })]]),
  ], { x: IN(4), y: IN(205), colW: [58, 93, 919, 88, 40, 70].map(IN), rowH: Array(rows.length + 1 + (d.ultima === false ? 0 : 1)).fill(IN(rh)) });
  const bottom = 205 + rh * (rows.length + 1 + (d.ultima === false ? 0 : 1));
  let y = bottom + 30;
  if (d.dcpoaTexto) {
    s.addText(d.dcpoaTexto, { ...box(20, y, 1240, 100), ...TXT, align: 'center', valign: 'top', fontFace: TFONT, bold: true, fontSize: pt(28), color: '000000' });
    y += 110;
  }
  if (d.resumo) {
    const rs = d.resumo;
    const ry = Math.max(530, y + 10);
    const o = { fontSize: 19.5 };
    s.addTable([
      ['PESO LIQUIDO FATURADO', 'FATURADO ANVISA', 'DCPOA(SIF)'].map((x) => cell(x, o)),
      [rs.liquidoFaturado, rs.faturadoAnvisa, rs.dcpoaSif].map((v) => cell(fmt(v), o)),
    ], { x: IN(167), y: IN(ry), colW: [315, 315, 314].map(IN), rowH: [IN(36), IN(34)] });
  }
}

function signatures(s, d) {
  const L = d.labels || [];
  const pos = [[85, 397, 185], [791, 1133, 185], [85, 397, 370], [823, 1135, 370], [480, 793, 513], [85, 412, 650], [807, 1135, 650]];
  L.slice(0, 7).forEach((lab, i) => {
    const [x1, x2, y] = pos[i];
    s.addShape('line', { x: IN(x1), y: IN(y), w: IN(x2 - x1), h: 0, line: { color: '7F7F7F', width: 2.25 } });
    s.addText(lab, { ...box(x1 - 40, y + 2, x2 - x1 + 80, 30), ...TXT, align: 'center', fontFace: FONT, fontSize: pt(22), color: '7F7F7F' });
  });
}

export async function exportPptx(slides, resolveImage, assets) {
  const pres = new PptxGenJS();
  pres.defineLayout({ name: 'W', width: IN(1280), height: IN(720) });
  pres.layout = 'W';
  const [coverBg, contentBg] = await Promise.all([loadBg('cover-bg.jpg', assets), loadBg('content-bg.jpg', assets)]);
  pres.defineSlideMaster({ title: 'COVER', background: { data: strip(coverBg) } });
  pres.defineSlideMaster({ title: 'CONTENT', background: { data: strip(contentBg) } });

  for (const d of slides) {
    const s = pres.addSlide({ masterName: d.kind === 'cover' ? 'COVER' : 'CONTENT' });
    if (d.kind === 'cover') { cover(s, d); continue; }
    titlePill(s, d.title || '');
    if (d.kind === 'checklist') checklist(s, d);
    else if (d.kind === 'images') await images(s, d, resolveImage);
    else if (d.kind === 'message') message(s, d);
    else if (d.kind === 'memorial') memorial(s, d);
    else if (d.kind === 'pedidos') pedidos(s, d);
    else if (d.kind === 'signatures') signatures(s, d);
    pageNum(s, d.page);
  }
  const buf = await pres.write({ outputType: 'arraybuffer' });
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
