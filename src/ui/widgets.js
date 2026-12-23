import { h, icon, toast } from './dom.js';
import { addFiles } from '../book/assets.js';

/** Área de soltar arquivos. onFiles(File[]) */
export function dropzone({ title, hint, accept = '.pdf,image/*', multiple = true, onFiles, compact }) {
  const input = h('input', { type: 'file', accept, multiple, class: 'sr', tabindex: -1 });
  const msg = h('span.dz-hint', hint || '');
  const box = h('label.dz' + (compact ? '.compact' : ''), {}, icon('upload', 20), h('span.dz-t', title), msg, input);
  const go = async (files) => {
    if (!files.length) return;
    box.classList.add('busy');
    try { await onFiles([...files], (t) => { msg.textContent = t; }); }
    catch (e) { console.error(e); toast(e.message || String(e), true); }
    box.classList.remove('busy');
    msg.textContent = hint || '';
    input.value = '';
  };
  input.addEventListener('change', () => go(input.files));
  box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('over'); });
  box.addEventListener('dragleave', () => box.classList.remove('over'));
  box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('over'); go(e.dataTransfer.files); });
  return box;
}

/**
 * Bloco de documento: título + dropzone + contagem + limpar.
 * assets = objeto {key: [{id,w,h}]} que é mutado.
 */
export function docField({ bookId, assets, key, title, hint, onChange, locked, semLimpar, aoEnviar }) {
  const wrap = h('div.doc');
  const draw = () => {
    const n = (assets[key] || []).length;
    wrap.replaceChildren(...[
      h('div.doc-h', h('span.doc-t', title), n ? h('span.doc-n', icon('check', 14), `${n} ${n > 1 ? 'páginas/fotos' : 'página/foto'}`) : h('span.doc-n.off', 'pendente')),
      locked ? null : dropzone({
        compact: true,
        title: n ? 'Adicionar mais' : 'Soltar PDF ou fotos',
        hint,
        onFiles: async (files, prog) => {
          const refs = await addFiles(bookId, files, prog);
          assets[key] = [...(assets[key] || []), ...refs];
          onChange?.();
          // a área continua ocupada enquanto lê o documento: mover de etapa espera
          try { await aoEnviar?.(files, prog); } finally { draw(); }
        },
      }),
      n && !locked && !semLimpar ? h('button.link', { type: 'button', onclick: () => { assets[key] = []; draw(); onChange?.(); } }, 'Limpar') : null,
    ].filter(Boolean));
  };
  draw();
  return wrap;
}

export const field = (label, input, cls = '') => h('label.fld' + (cls ? '.' + cls : ''), h('span', label), input);
