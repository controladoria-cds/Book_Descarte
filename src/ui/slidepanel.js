// Painel lateral da Criação: prévia ao vivo dos slides + edição das fotos da parte 1
// (reordenar/remover slides, mover fotos entre slides e seções). Edita book.part1.assets.
import { h, icon } from './dom.js';
import { buildSlides, SECOES_P1 } from '../book/slides.js';
import { slideToCanvas } from '../book/render-canvas.js';
import { makeEnv } from '../book/assets.js';
import { store } from '../store/index.js';

const EDITAVEL = new Set(['veiculoBalanca', 'veiculoDoca', 'fotosAntes', 'fotosApos', 'fotosCarregamento']); // seções de foto
const W = 440;

/** local: Map id->Blob das fotos ainda não enviadas ao store. onEdit: chamado após cada edição. */
export function slidePanel({ book, local, onEdit, actions }) {
  const A = () => book.part1.assets;
  const count = h('span.muted');
  const list = h('div.pv-l');
  const el = h('aside.pv', h('div.pv-h', h('div.row', h('h3', 'Prévia do book'), count), actions,
    h('p.muted.hint', 'Arraste fotos entre slides e seções. Slides de fotos reagrupam a cada 4 fotos.')), list);

  const cache = new Map(); // assinatura do slide -> canvas pronto
  const urls = new Map();
  const urlOf = (id) => {
    if (!urls.has(id)) urls.set(id, (async () => URL.createObjectURL(local.get(id) || await store.getAssetBlob(book.id, id)))());
    return urls.get(id);
  };

  async function paint(holder, s) {
    try {
      const sig = JSON.stringify(s);
      let c = cache.get(sig);
      if (!c) {
        const env = makeEnv(book.id, local);
        try { c = await slideToCanvas(s, env, W); } finally { env.release(); }
        if (cache.size > 120) cache.clear();
        cache.set(sig, c);
      }
      const out = document.createElement('canvas');
      out.width = c.width; out.height = c.height;
      out.getContext('2d').drawImage(c, 0, 0);
      holder.replaceChildren(out);
    } catch (e) { console.error(e); holder.textContent = 'Erro ao desenhar'; }
  }

  // ---- edição
  const mover = (refs, key, anchor, after) => {
    if (anchor && refs.includes(anchor)) return;
    const a = A();
    for (const k of Object.keys(a)) a[k] = (a[k] || []).filter((r) => !refs.includes(r));
    const l = (a[key] ||= []);
    const i = anchor && l.includes(anchor) ? l.indexOf(anchor) + (after ? 1 : 0) : l.length;
    l.splice(i, 0, ...refs);
    onEdit();
  };
  const remover = (refs) => {
    const a = A();
    for (const k of Object.keys(a)) a[k] = (a[k] || []).filter((r) => !refs.includes(r));
    onEdit();
  };

  let drag = null;
  const limpa = () => list.querySelectorAll('.over-b,.over-a,.over-m,.over').forEach((e) => e.classList.remove('over-b', 'over-a', 'over-m', 'over'));

  function card(s, slides, io) {
    const edit = EDITAVEL.has(s.key);
    const holder = h('div.sl-c');
    holder._s = s; holder._p = paint;
    io.observe(holder);
    const mesmos = slides.filter((x) => x.key === s.key && x.kind === 'images');
    const pos = mesmos.indexOf(s);
    const irPara = (alvo, depois) => mover(s.images, s.key, depois ? alvo.images.at(-1) : alvo.images[0], depois);
    const ib = (ic, label, fn, off) => h('button.ib', { type: 'button', title: label, 'aria-label': label, disabled: off, onclick: fn }, icon(ic, 16));
    const c = h('div.sl' + (edit && s.kind === 'images' ? '.edit' : ''), { draggable: edit && s.kind === 'images', 'aria-label': `Slide ${s.page}` },
      h('div.sl-h', h('span.sl-n', String(s.page)), h('span.sl-t', { title: s.title || 'Capa' }, s.title || 'Capa'),
        edit && s.kind === 'images' ? [
          ib('up', 'Subir slide', () => irPara(mesmos[pos - 1], false), pos <= 0),
          ib('down', 'Descer slide', () => irPara(mesmos[pos + 1], true), pos >= mesmos.length - 1),
          ib('x', 'Remover slide', () => remover(s.images)),
        ] : null),
      holder,
      edit && s.kind === 'images' && s.images.length > 1 ? h('div.chips', s.images.map((r) => {
        const img = h('img', { alt: '', loading: 'lazy' });
        if (!window.__noimg) urlOf(r.id).then((u) => { img.src = u; });
        const chip = h('div.chip', { draggable: true, 'data-id': r.id }, img,
          h('button.x', { type: 'button', 'aria-label': 'Remover foto', onclick: () => remover([r]) }, icon('x', 14)));
        chip._r = r;
        chip.addEventListener('dragstart', (e) => { e.stopPropagation(); drag = { refs: [r] }; e.dataTransfer.setData('text/plain', 'foto'); e.dataTransfer.effectAllowed = 'move'; });
        chip.addEventListener('dragend', () => { drag = null; limpa(); });
        return chip;
      })) : null);
    if (edit && s.kind === 'images') {
      c.addEventListener('dragstart', (e) => { drag = { refs: [...s.images] }; e.dataTransfer.setData('text/plain', 'slide'); e.dataTransfer.effectAllowed = 'move'; c.classList.add('drag'); });
      c.addEventListener('dragend', () => { drag = null; c.classList.remove('drag'); limpa(); });
    }
    if (edit) {
      const ondeSolta = (e) => {
        const chip = e.target.closest?.('.chip');
        if (chip) return { anchor: chip._r, after: false, chip };
        if (!s.images?.length) return { anchor: null, after: false, msg: true };
        const r = c.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        return { anchor: after ? s.images.at(-1) : s.images[0], after };
      };
      c.addEventListener('dragover', (e) => {
        if (!drag) return;
        e.preventDefault();
        limpa();
        const d = ondeSolta(e);
        if (d.chip) d.chip.classList.add('over'); else c.classList.add(d.msg ? 'over-m' : d.after ? 'over-a' : 'over-b');
      });
      c.addEventListener('drop', (e) => {
        if (!drag) return;
        e.preventDefault();
        const d = ondeSolta(e);
        const refs = drag.refs;
        drag = null; limpa();
        mover(refs, s.key, d.anchor, d.after);
      });
    }
    return c;
  }

  let io;
  function update() {
    const slides = buildSlides(book);
    io?.disconnect();
    io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { io.unobserve(e.target); e.target._p(e.target, e.target._s); }
    }), { root: list, rootMargin: '300px' });
    list.replaceChildren(...slides.map((s) => card(s, slides, io)));
    count.textContent = `${slides.length} slides`;
    return slides.length;
  }
  return { el, update };
}
