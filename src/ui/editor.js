// Editor em tela cheia: qual foto vai em cada slide e em que ordem.
// Trabalha numa cópia (seção -> slides -> fotos) e só grava em book.part1.assets no "Salvar".
import { h, icon, toast } from './dom.js';
import { buildSlides, grupos, POR_SLIDE, SECOES_P1 } from '../book/slides.js';

export const SECOES_FOTO = ['veiculoBalanca', 'veiculoDoca', 'fotosAntes', 'fotosApos', 'fotosCarregamento'];

/** banco: todas as fotos conhecidas; as que não estão em nenhuma seção aparecem como "não usadas". */
export function editorFotos({ book, banco, paint, urlOf, onSave }) {
  const A = book.part1.assets;
  const G = Object.fromEntries(SECOES_FOTO.map((k) => [k, grupos(A[k] || [])]));
  const inicial = () => JSON.stringify(SECOES_FOTO.map((k) => G[k].map((g) => g.map((r) => r.id))));
  const antes = inicial();
  const usadas = () => new Set([...Object.entries(A).filter(([k]) => !G[k]).flatMap(([, l]) => l), ...Object.values(G).flat(2)]);
  const livres = () => { const u = usadas(); return [...new Set(banco)].filter((r) => !u.has(r)); };

  // cópia do book com a composição do editor (g marca o slide de cada foto)
  const montar = () => Object.fromEntries(SECOES_FOTO.map((k) => [k, G[k].flatMap((g, i) => g.map((r) => ({ ...r, g: i })))]));
  const slidesAgora = () => buildSlides({ ...book, part1: { ...book.part1, assets: { ...A, ...montar() } } });

  let slides = slidesAgora();
  const primeiro = slides.findIndex((s) => G[s.key] && s.kind === 'images');
  let cur = Math.max(0, primeiro);
  let sel = null; // foto selecionada no slide atual
  let drag = null; // {ref} ou {slide: {key, i}}

  const indice = (s) => slides.filter((x) => x.key === s.key && x.kind === 'images').indexOf(s);
  const grupoAtual = () => { const s = slides[cur]; return G[s.key] && s.kind === 'images' ? G[s.key][indice(s)] : null; };
  const onde = (ref) => {
    for (const k of SECOES_FOTO) for (const g of G[k]) if (g.includes(ref)) return { k, g };
    return null;
  };
  const limpar = () => SECOES_FOTO.forEach((k) => { G[k] = G[k].filter((g) => g.length); });
  /** redesenha e vai para o slide que contém `alvo` (um grupo), se houver */
  function depois(alvo) {
    limpar();
    slides = slidesAgora();
    if (alvo?.length) {
      const i = slides.findIndex((s) => G[s.key] && s.kind === 'images' && G[s.key][indice(s)] === alvo);
      if (i >= 0) cur = i;
    }
    cur = Math.min(cur, slides.length - 1);
    if (sel && !grupoAtual()?.includes(sel)) sel = null;
    draw();
  }

  // ---- operações
  const tirar = (ref) => {
    const o = onde(ref);
    if (!o) return;
    o.g.splice(o.g.indexOf(ref), 1);
    if (sel === ref) sel = null;
    depois(o.g);
  };
  // troca de lugar; se uma delas está fora (não usada), ela substitui a outra
  const trocar = (a, b) => {
    if (a === b) return;
    const x = onde(a), y = onde(b);
    const i = x?.g.indexOf(a), j = y?.g.indexOf(b);
    if (x) x.g[i] = b;
    if (y) y.g[j] = a;
    sel = null;
    depois(grupoAtual());
  };
  const levar = (ref, k, g) => { // para o grupo g (ou um slide novo no fim da seção k)
    const o = onde(ref);
    if (g && o?.g === g) return;
    if (g && g.length >= POR_SLIDE) return toast(`O slide já tem ${POR_SLIDE} fotos. Solte sobre uma foto para trocar.`, true);
    o?.g.splice(o.g.indexOf(ref), 1);
    if (!g) G[k].push(g = []);
    g.push(ref);
    sel = null;
    depois(g);
  };
  const novoSlide = (ref) => {
    const s = slides[cur];
    const atual = grupoAtual();
    const o = onde(ref);
    o?.g.splice(o.g.indexOf(ref), 1);
    const g = [ref];
    G[s.key].splice(atual ? G[s.key].indexOf(atual) + 1 : G[s.key].length, 0, g);
    sel = null;
    depois(g);
  };
  const moverSlide = (k, de, para) => {
    if (para < 0 || para >= G[k].length || de === para) return;
    const [g] = G[k].splice(de, 1);
    G[k].splice(para, 0, g);
    depois(g);
  };
  const andar = (ref, d) => {
    const g = onde(ref).g;
    const i = g.indexOf(ref), j = i + d;
    if (j < 0 || j >= g.length) return;
    [g[i], g[j]] = [g[j], g[i]];
    depois(g);
  };
  const usar = (ref) => { // clique numa foto não usada
    if (sel) return trocar(ref, sel);
    const s = slides[cur];
    if (!G[s.key]) return toast('Abra um slide de fotos para receber a foto.', true);
    const g = grupoAtual();
    if (g && g.length >= POR_SLIDE) return novoSlide(ref);
    levar(ref, s.key, g);
  };

  // ---- desenho
  const solta = (el, aceita, fazer) => {
    el.addEventListener('dragover', (e) => { if (drag && aceita()) { e.preventDefault(); e.stopPropagation(); el.classList.add('over'); } });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', (e) => {
      if (!drag || !aceita()) return;
      e.preventDefault(); e.stopPropagation();
      el.classList.remove('over');
      const d = drag;
      drag = null;
      fazer(d);
    });
  };
  const arrasta = (el, dados) => {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => { drag = dados(); e.dataTransfer.setData('text/plain', 'foto'); e.dataTransfer.effectAllowed = 'move'; });
    el.addEventListener('dragend', () => { drag = null; dlg.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); });
  };
  const foto = (ref, nome, onclick) => {
    const img = h('img', { alt: '', draggable: false });
    if (!window.__noimg) urlOf(ref.id).then((u) => { img.src = u; });
    const b = h('button.ed-f', { type: 'button', 'data-id': ref.id, 'aria-label': nome, onclick }, img);
    arrasta(b, () => ({ ref }));
    return b;
  };

  const rail = h('nav.ed-rail', { 'aria-label': 'Slides' });
  const stage = h('div.ed-stage');
  const bar = h('div.ed-bar');
  const tray = h('div.ed-tray-l');
  const trayN = h('h3');
  const trayBox = h('section.ed-tray', trayN, tray);
  solta(trayBox, () => drag.ref && onde(drag.ref), (d) => tirar(d.ref));

  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { io.unobserve(e.target); paint(e.target, e.target._s, 220); }
  }), { root: rail, rootMargin: '300px' });

  function drawRail() {
    const top = rail.scrollTop;
    io.disconnect();
    rail.replaceChildren(...slides.map((s, i) => {
      const holder = h('span.ed-th-c');
      holder._s = s;
      io.observe(holder);
      const b = h('button.ed-th' + (G[s.key] ? '.edit' : ''), {
        type: 'button', 'aria-label': `Slide ${s.page}: ${s.title || 'Capa'}`, 'aria-current': i === cur ? 'true' : null,
        onclick: () => { cur = i; sel = null; draw(); },
      }, h('span.ed-th-n', String(s.page)), holder);
      if (G[s.key]) {
        const gi = s.kind === 'images' ? indice(s) : -1;
        if (gi >= 0) arrasta(b, () => ({ slide: { k: s.key, i: gi } }));
        solta(b, () => (drag.slide ? drag.slide.k === s.key && gi >= 0 : true),
          (d) => (d.slide ? moverSlide(s.key, d.slide.i, gi) : levar(d.ref, s.key, gi >= 0 ? G[s.key][gi] : null)));
      }
      return b;
    }));
    rail.scrollTop = top;
    rail.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }

  function drawStage() {
    const s = slides[cur];
    const g = grupoAtual();
    if (!g) {
      const c = h('div.ed-slide');
      paint(c, s, 1280);
      if (G[s.key]) solta(c, () => drag.ref, (d) => levar(d.ref, s.key, null));
      stage.replaceChildren(c);
    } else {
      const fotos = h('div.ed-ph', g.map((ref, i) => {
        const b = foto(ref, `Foto ${i + 1} do slide`, () => { sel = sel === ref ? null : ref; draw(); });
        b.setAttribute('aria-pressed', String(sel === ref));
        solta(b, () => drag.ref && drag.ref !== ref, (d) => trocar(d.ref, ref));
        return b;
      }));
      const c = h('div.ed-slide.model', { style: `background-image:url(${import.meta.env.BASE_URL}assets/content-bg.jpg)` },
        h('div.ed-pill', s.title), fotos, h('div.ed-pag', String(s.page)));
      solta(c, () => drag.ref && onde(drag.ref)?.g !== g, (d) => levar(d.ref, s.key, g));
      stage.replaceChildren(c);
    }
  }

  function drawBar() {
    const s = slides[cur];
    if (!G[s.key]) return bar.replaceChildren(h('p.muted', 'Este slide não tem fotos para organizar. Escolha um slide de fotos na lista.'));
    const gi = s.kind === 'images' ? indice(s) : -1;
    const g = grupoAtual();
    const nome = SECOES_P1.find((x) => x.key === s.key).t;
    const bt = (label, fn, off, ic) => h('button.btn', { type: 'button', onclick: fn, disabled: off }, ic ? icon(ic, 16) : null, label);
    if (sel && g?.includes(sel)) {
      const i = g.indexOf(sel);
      bar.replaceChildren(
        h('strong', `Foto ${i + 1}`),
        bt('Para a esquerda', () => andar(sel, -1), i === 0),
        bt('Para a direita', () => andar(sel, 1), i === g.length - 1),
        bt('Novo slide com ela', () => novoSlide(sel), g.length === 1),
        bt('Tirar do slide', () => tirar(sel), false, 'x'),
        h('p.muted', 'Ou clique numa foto não usada para trocar.'),
      );
    } else if (g) {
      bar.replaceChildren(
        h('strong', `${nome}: slide ${gi + 1} de ${G[s.key].length}`),
        bt('Subir slide', () => moverSlide(s.key, gi, gi - 1), gi === 0, 'up'),
        bt('Descer slide', () => moverSlide(s.key, gi, gi + 1), gi === G[s.key].length - 1, 'down'),
        bt('Remover slide', () => { g.length = 0; depois(); }, false, 'x'),
        h('p.muted', 'Clique numa foto para mover ou tirar. Arraste para trocar de lugar.'),
      );
    } else {
      bar.replaceChildren(h('strong', `${nome}: sem fotos`), h('p.muted', 'Clique numa foto não usada ou arraste para o slide.'));
    }
  }

  function drawTray() {
    const l = livres();
    trayN.textContent = `Fotos não usadas (${l.length})`;
    tray.replaceChildren(...(l.length
      ? l.map((ref, i) => foto(ref, `Usar foto não usada ${i + 1}`, () => usar(ref)))
      : [h('p.muted', 'Nenhuma. Fotos tiradas de um slide aparecem aqui.')]));
  }

  function draw() { drawRail(); drawStage(); drawBar(); drawTray(); }

  const fechar = () => { io.disconnect(); dlg.close(); dlg.remove(); };
  const cancelar = () => {
    if (inicial() !== antes && !confirm('Descartar as mudanças nas fotos?')) return;
    fechar();
  };
  const salvar = () => {
    if (inicial() !== antes) {
      for (const k of SECOES_FOTO) {
        A[k] = G[k].flatMap((g, i) => g.map((r) => { r.g = i; return r; }));
      }
      onSave();
    }
    fechar();
  };

  const dlg = h('dialog.ed', { 'aria-labelledby': 'ed-t', oncancel: (e) => { e.preventDefault(); cancelar(); },
    // o Chrome fecha o diálogo no 2º Esc mesmo com preventDefault no cancel
    onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); cancelar(); } } },
    h('header.ed-h',
      h('h2', { id: 'ed-t' }, 'Organizar fotos'),
      h('div.acts',
        h('button.btn', { type: 'button', onclick: cancelar }, 'Cancelar'),
        h('button.btn.primary', { type: 'button', onclick: salvar }, 'Salvar'))),
    rail, h('div.ed-main', stage, bar), trayBox);
  document.body.append(dlg);
  dlg.showModal();
  draw();
}
