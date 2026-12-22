// Painel lateral da Criação: prévia ao vivo dos slides (só leitura; fotos se organizam no editor).
import { h } from './dom.js';
import { buildSlides } from '../book/slides.js';

const W = 440;

export function slidePanel({ book, paint, actions }) {
  const count = h('span.muted');
  const list = h('div.pv-l');
  const el = h('aside.pv', h('div.pv-h', h('div.row', h('h3', 'Prévia do book'), count), actions), list);

  let io;
  function update() {
    const slides = buildSlides(book);
    io?.disconnect();
    io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { io.unobserve(e.target); paint(e.target, e.target._s, W); }
    }), { root: list, rootMargin: '300px' });
    list.replaceChildren(...slides.map((s) => {
      const holder = h('div.sl-c');
      holder._s = s;
      io.observe(holder);
      return h('div.sl', { 'aria-label': `Slide ${s.page}` },
        h('div.sl-h', h('span.sl-n', String(s.page)), h('span.sl-t', { title: s.title || 'Capa' }, s.title || 'Capa')),
        holder);
    }));
    count.textContent = `${slides.length} slides`;
    return slides.length;
  }
  return { el, update };
}
