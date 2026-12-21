// Renderiza um slide (modelo de slides.js) em canvas 1280x720 lógicos. Usado na prévia e no PDF.
const FONT = '"Century Gothic", "Segoe UI", Poppins, Arial, sans-serif';
const OR = '#F39200';
const RED = '#E10A17';
const fmt = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const f = (px, w = '') => `${w} ${px}px ${FONT}`.trim();

const _bg = {};
async function bg(name) {
  if (!_bg[name]) {
    _bg[name] = new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = `${import.meta.env.BASE_URL}assets/${name}-bg.jpg`;
    });
  }
  return _bg[name];
}

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const w of para.split(/\s+/)) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    lines.push(cur);
  }
  return lines;
}

function pill(ctx, title) {
  ctx.font = f(23, 'bold');
  const w = Math.min(1100, ctx.measureText(title).width + 56);
  ctx.beginPath();
  ctx.roundRect(20, 20, w, 40, 20);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#dcdcdc';
  ctx.stroke();
  ctx.fillStyle = OR;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(title, 48, 41);
}

function cell(ctx, x, y, w, h, text, o = {}) {
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = o.color || '#000';
  ctx.font = f(o.size || 15, o.bold ? 'bold' : '');
  ctx.textBaseline = 'middle';
  ctx.textAlign = o.align || 'center';
  const tx = o.align === 'left' ? x + 6 : o.align === 'right' ? x + w - 6 : x + w / 2;
  if (o.wrap) {
    const ls = wrap(ctx, text, w - 12);
    const lh = (o.size || 15) * 1.15;
    ls.forEach((l, i) => ctx.fillText(l, tx, y + h / 2 + (i - (ls.length - 1) / 2) * lh));
  } else ctx.fillText(text, tx, y + h / 2 + 1);
}

function check(ctx, x, y, w, h) {
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, y + h * 0.55);
  ctx.lineTo(x + w * 0.42, y + h * 0.78);
  ctx.lineTo(x + w * 0.8, y + h * 0.2);
  ctx.stroke();
}

function contain(ctx, img, x, y, w, h) {
  const k = Math.min(w / img.width, h / img.height);
  const dw = img.width * k;
  const dh = img.height * k;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

const DRAW = {
  cover(ctx, s) {
    ctx.fillStyle = '#F5A000';
    ctx.font = f(28, 'bold');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.filial, 1250, 112);
    ctx.fillStyle = '#F58A2D';
    ctx.textAlign = 'center';
    ctx.font = f(50, 'bold');
    ctx.fillText('Descarte de Produtos', 640, 532);
    ctx.fillText('Impróprios para Consumo', 640, 598);
    ctx.strokeStyle = '#8a8a8a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(418, 636);
    ctx.lineTo(868, 636);
    ctx.stroke();
    ctx.fillStyle = '#7f7f7f';
    ctx.font = f(22);
    ctx.textAlign = 'left';
    ctx.fillText(s.data, 652, 662);
  },

  checklist(ctx, s) {
    ctx.font = f(24);
    const items = s.items.map((t) => wrap(ctx, t, 1000));
    const lh = 29;
    const total = items.reduce((t, l) => t + l.length * lh, 0);
    const gap = Math.min(40, Math.max(14, (560 - total) / Math.max(1, items.length - 1)));
    let y = 108;
    items.forEach((lines, i) => {
      ctx.fillStyle = '#000';
      ctx.font = f(24);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.start + i), 38, y + 22);
      check(ctx, 63, y, 67, 47);
      ctx.textAlign = 'left';
      lines.forEach((l, j) => {
        let x = 142;
        l.split(/(DESCARACTERIZADOS)/).forEach((part) => {
          const red = part === 'DESCARACTERIZADOS';
          ctx.font = f(24, red ? 'bold' : '');
          ctx.fillStyle = red ? '#C00000' : '#000';
          ctx.fillText(part, x, y + 22 + j * lh);
          x += ctx.measureText(part).width;
        });
      });
      y += lines.length * lh + gap;
    });
  },

  async images(ctx, s, env) {
    const imgs = await Promise.all(s.images.map((i) => env.getImage(i.id)));
    const n = imgs.length;
    const top = 92;
    const bottom = s.caption ? 600 : 668;
    const gap = 8;
    const sw = (1260 - gap * (n - 1)) / n;
    imgs.forEach((im, i) => im && contain(ctx, im, 10 + i * (sw + gap), top, sw, bottom - top));
    if (s.caption) {
      ctx.fillStyle = '#000';
      ctx.font = f(22, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      wrap(ctx, s.caption, 900).forEach((l, i) => ctx.fillText(l, 640, 606 + i * 28));
    }
  },

  message(ctx, s) {
    ctx.fillStyle = '#2b2b2b';
    ctx.font = f(34, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ls = wrap(ctx, s.text, 1000);
    ls.forEach((l, i) => ctx.fillText(l, 640, 360 + (i - (ls.length - 1) / 2) * 48));
  },

  memorial(ctx, s) {
    ctx.fillStyle = '#000';
    ctx.font = f(34, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEMÓRIA DE CÁLCULO', 653, 125);
    cell(ctx, 137, 148, 245, 26, `CARGA      ${s.carga}`, { align: 'left', size: 15 });
    cell(ctx, 473, 148, 243, 26, `PLACA      ${s.placa}`, { align: 'left', size: 15 });
    const X = 137;
    const W1 = [158, 179, 162, 174, 217, 141];
    const row = (y, hs, vs, ws, redLast, hh = 25, vh = 27) => {
      let x = X;
      ws.forEach((w, i) => {
        cell(ctx, x, y, w, hh, hs[i], { size: 15, color: redLast && i === ws.length - 1 ? RED : '#000', bold: redLast && i === ws.length - 1 });
        cell(ctx, x, y + hh, w, vh, vs[i], { size: 15 });
        x += w;
      });
    };
    const t = s.top;
    row(185, ['PESO ABERTURA', 'PESO FECHAMENTO', 'PESO CARREGADO', 'PESO DE PALLETS', 'PESO BRUTO NF', 'DIVERGÊNCIA KG'],
      [fmt(t.abertura), fmt(t.fechamento), fmt(t.carregado), fmt(t.pallets, 0 + (t.pallets % 1 ? 2 : 0)), fmt(t.nf), fmt(t.div)], W1, true);
    const total = W1.reduce((a, b) => a + b, 0);
    cell(ctx, X, 245, total, 27, 'DIVERGÊNCIA REAL', { size: 20, bold: true });
    const r = s.real;
    row(273, ['PESO ABERTURA', 'PESO FECHAMENTO', 'PESO CARREGADO', 'PESO PALLET/COMBO', 'PESO LÍQUIDO PEDIDOS', 'DIVERGÊNCIA KG'],
      [fmt(r.abertura), fmt(r.fechamento), fmt(r.carregado), fmt(r.palletCombo, 1), fmt(r.liqPedidos), fmt(r.div)], W1, true, 26, 26);
    // texto
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const linhas = [
      [['O WYMS COMPARA PESO CARREGADO VS PESO BRUTO FATURADO, PARA OS PROCESSOS DE DESCARTE O PESO CARREGADO SERÁ', '']],
      [['SEMPRE O LÍQUIDO TENDO EM VISTA QUE OS ', ''], ['PRODUTOS', RED], [' PRECISAM ESTAR ', ''], ['DESCARACTERIZADOS.', RED]],
      [['MTR É GERADO CONFORME PESO LIQUIDO CARREGADO SEM OS PESOS DOS COMBOS E PALLETS.', 'b']],
    ];
    linhas.forEach((parts, i) => {
      const fontOf = (c) => f(16, c === 'b' || c === RED ? 'bold' : '');
      const wTot = parts.reduce((a, [tx, c]) => (ctx.font = fontOf(c), a + ctx.measureText(tx).width), 0);
      let x = 653 - wTot / 2;
      parts.forEach(([tx, c]) => {
        ctx.font = fontOf(c);
        ctx.fillStyle = c === RED ? RED : '#000';
        ctx.fillText(tx, x, 380 + i * 26);
        x += ctx.measureText(tx).width;
      });
    });
    // combos
    const cw = [73, 147, 84, 86];
    const cx = 874;
    let y = 470;
    let x = cx;
    ['COMBO', 'PESO COMBO\n(PLT+PAPELÃO)', 'PESO LIQ', 'PESO BRT'].forEach((h, i) => {
      cell(ctx, x, y, cw[i], 50, h.replace('\n', ' '), { size: 14, bold: true, wrap: true });
      x += cw[i];
    });
    y += 50;
    const rows = s.combos.rows;
    const rh = Math.min(28, Math.floor(180 / Math.max(rows.length + 1, 1)));
    rows.forEach((c) => {
      const v = [c.combo, fmt(c.pesoCombo, 1), fmt(c.liq), fmt(c.brt)];
      let xx = cx;
      v.forEach((tx, i) => { cell(ctx, xx, y, cw[i], rh, tx, { size: 15 }); xx += cw[i]; });
      y += rh;
    });
    const tt = s.combos.total;
    let xx = cx;
    ['TOTAL', fmt(tt.pesoCombo, 1), fmt(tt.liq), fmt(tt.brt)].forEach((tx, i) => {
      cell(ctx, xx, y, cw[i], rh, tx, { size: 15, bold: true });
      xx += cw[i];
    });
  },

  pedidos(ctx, s) {
    ctx.fillStyle = '#000';
    ctx.font = f(22, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RESUMO PEDIDOS', 640, 168);
    const W = [62, 93, 919, 88, 118];
    const X = 0;
    let y = 205;
    const rh = 22;
    let x = X;
    ['PEDIDO', 'NOTA FISCAL', 'MOTIVO', 'PESO', 'VALOR'].forEach((h, i) => { cell(ctx, x, y, W[i], rh, h, { size: 12, bold: true }); x += W[i]; });
    y += rh;
    const mrh = s.rows.length > 8 ? 20 : 25;
    s.rows.forEach((r) => {
      let xx = X;
      [r.pedido, r.nf, r.motivo, fmt(r.peso), `R$ ${fmt(r.valor)}`].forEach((tx, i) => {
        cell(ctx, xx, y, W[i], mrh, tx, { size: i === 2 ? 10 : 12, bold: i < 2 || i === 3, align: i === 2 ? 'center' : i === 4 ? 'right' : 'center' });
        xx += W[i];
      });
      y += mrh;
    });
    if (s.ultima !== false) {
      cell(ctx, X, y, W[0] + W[1] + W[2], rh, 'Total Geral', { size: 12 });
      cell(ctx, X + W[0] + W[1] + W[2], y, W[3], rh, fmt(s.totalPeso), { size: 12, bold: true });
      cell(ctx, X + W[0] + W[1] + W[2] + W[3], y, W[4], rh, `R$ ${fmt(s.totalValor)}`, { size: 12, bold: true, align: 'right' });
      y += rh;
    }
    if (s.dcpoaTexto) {
      ctx.fillStyle = '#000';
      ctx.font = f(27, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ls = wrap(ctx, s.dcpoaTexto, 1220);
      ls.forEach((l, i) => ctx.fillText(l, 640, Math.max(y + 60, 400) + i * 34));
    }
    if (s.resumo) {
      const cw = [315, 315, 315];
      let xx = 167;
      const yy = 530;
      [['PESO LIQUIDO FATURADO', s.resumo.liquidoFaturado], ['FATURADO ANVISA', s.resumo.faturadoAnvisa], ['DCPOA(SIF)', s.resumo.dcpoaSif]].forEach(([h, v], i) => {
        cell(ctx, xx, yy, cw[i], 36, h, { size: 22, bold: true });
        cell(ctx, xx, yy + 36, cw[i], 36, fmt(v), { size: 22 });
        xx += cw[i];
      });
    }
  },

  signatures(ctx, s) {
    const pos = [[85, 397, 185], [791, 1134, 184], [85, 397, 370], [823, 1135, 370], [480, 792, 513], [85, 412, 650], [807, 1134, 650]];
    s.labels.forEach((l, i) => {
      const [x1, x2, y] = pos[i];
      ctx.strokeStyle = '#808080';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
      ctx.fillStyle = '#777';
      ctx.font = f(22);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(l, (x1 + x2) / 2, y + 6);
    });
  },
};

/**
 * @param ctx contexto 2D já escalado (1 unidade = 1px de 1280x720)
 * @param env {getImage(id) => Promise<drawable>}
 */
export async function drawSlide(ctx, slide, env) {
  const cover = slide.kind === 'cover';
  ctx.drawImage(await bg(cover ? 'cover' : 'content'), 0, 0, 1280, 720);
  if (!cover) {
    pill(ctx, slide.title);
    ctx.fillStyle = OR;
    ctx.font = f(22, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(slide.page), 640, 687);
  }
  await DRAW[slide.kind](ctx, slide, env);
}

export async function slideToCanvas(slide, env, width = 1280) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * 9) / 16);
  const ctx = c.getContext('2d');
  ctx.scale(width / 1280, width / 1280);
  await drawSlide(ctx, slide, env);
  return c;
}
