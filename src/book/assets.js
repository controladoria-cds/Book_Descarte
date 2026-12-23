// Ponte entre arquivos do usuário, store e renderizadores.
import { store } from '../store/index.js';
import { fileToImages } from '../parse/pdf.js';
import { emParalelo } from './paralelo.js';

/** Envia arquivos (PDF vira 1 imagem por página) -> [{id,w,h}] */
export async function addFiles(bookId, files, onProgress = () => {}) {
  const refs = [];
  for (const f of files) {
    const imgs = await fileToImages(f, (i, n) => onProgress(`${f.name}: página ${i}/${n}`));
    refs.push(...await emParalelo(imgs, async (im) => ({ id: await store.putAsset(bookId, im.blob, { name: f.name, w: im.w, h: im.h }), w: im.w, h: im.h }),
      (i, n) => onProgress(`${f.name}: salvando ${i} de ${n}`)));
  }
  return refs;
}

/** Ambiente de desenho (local = Map id->Blob de fotos ainda não enviadas): carrega imagens sob demanda e libera depois do slide. */
export function makeEnv(bookId, local) {
  const open = [];
  return {
    async getImage(id) {
      const bmp = await createImageBitmap(local?.get(id) || await store.getAssetBlob(bookId, id));
      open.push(bmp);
      return bmp;
    },
    release() { open.splice(0).forEach((b) => b.close()); },
  };
}

const toDataUrl = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

/** Para o exportador PPTX. */
export const pptxResolver = (bookId) => async (id) => {
  const blob = await store.getAssetBlob(bookId, id);
  const bmp = await createImageBitmap(blob);
  const out = { dataUrl: await toDataUrl(blob), w: bmp.width, h: bmp.height };
  bmp.close();
  return out;
};
