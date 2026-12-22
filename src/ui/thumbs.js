// Desenho dos slides (com cache) e URL das fotos, usado pela prévia e pelo editor.
import { slideToCanvas } from '../book/render-canvas.js';
import { makeEnv } from '../book/assets.js';
import { store } from '../store/index.js';

/** local: Map id->Blob das fotos ainda não enviadas ao store. */
export function pintor(bookId, local) {
  const cache = new Map(); // largura + slide -> canvas pronto
  const urls = new Map();
  const urlOf = (id) => {
    if (!urls.has(id)) urls.set(id, (async () => URL.createObjectURL(local.get(id) || await store.getAssetBlob(bookId, id)))());
    return urls.get(id);
  };

  async function paint(holder, s, w) {
    const sig = w + JSON.stringify(s);
    holder.dataset.sig = sig; // um desenho atrasado não sobrescreve o mais novo
    try {
      let c = cache.get(sig);
      if (!c) {
        const env = makeEnv(bookId, local);
        try { c = await slideToCanvas(s, env, w); } finally { env.release(); }
        if (cache.size > 120) cache.clear();
        cache.set(sig, c);
      }
      if (holder.dataset.sig !== sig) return;
      const out = document.createElement('canvas');
      out.width = c.width; out.height = c.height;
      out.getContext('2d').drawImage(c, 0, 0);
      holder.replaceChildren(out);
    } catch (e) { console.error(e); holder.textContent = 'Erro ao desenhar'; }
  }
  return { paint, urlOf };
}
