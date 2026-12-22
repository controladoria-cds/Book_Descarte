// OCR das páginas escaneadas (tesseract.js no navegador; baixado só quando preciso).
// Devolve o texto e o quanto girar a página para ficar em pé.
import { regra } from './classify.js';
// tudo servido pelo próprio site (sem CDN): proxy corporativo pode barrar, e os documentos não saem do navegador
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';

const girar = (img, graus) => {
  const deitado = graus % 180 !== 0;
  const c = document.createElement('canvas');
  c.width = deitado ? img.height : img.width;
  c.height = deitado ? img.width : img.height;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate((graus * Math.PI) / 180);
  g.drawImage(img, -img.width / 2, -img.height / 2);
  return c;
};

const abs = (u) => new URL(u, location.href).href; // o worker roda de um blob: e não resolve caminho relativo

const LADO = 1400; // reduzir acelera muito a leitura sem perder os títulos
const menor = (img) => {
  const k = Math.min(1, LADO / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
};

export async function abrirOcr() {
  const { createWorker } = await import('tesseract.js');
  // public/tessdata/por.traineddata.gz (de @tesseract.js-data/por 4.0.0_best_int)
  const worker = await createWorker('por', 1, { workerPath: abs(workerPath), corePath: abs(corePath), langPath: abs(`${import.meta.env.BASE_URL}tessdata`) });
  let ultimo = 0; // o giro que deu certo na página anterior é tentado primeiro
  return {
    async ler(blob) {
      const bmp = await createImageBitmap(blob);
      const img = menor(bmp);
      bmp.close();
      let melhor = { conf: -1, texto: '', graus: 0 };
      try {
        for (const graus of new Set([ultimo, 0, 270, 90, 180])) {
          const { data } = await worker.recognize(girar(img, graus));
          if (data.confidence > melhor.conf) melhor = { conf: data.confidence, texto: data.text, graus };
          // qualquer título conhecido (das duas partes) já indica que a página está em pé
          if (data.confidence >= 60 || (data.confidence >= 35 && (regra(data.text, 1) || regra(data.text, 2)))) break;
        }
      } finally { img.width = 0; }
      ultimo = melhor.graus;
      return melhor;
    },
    fechar: () => worker.terminate(),
  };
}

export async function girarBlob(blob, graus) {
  const img = await createImageBitmap(blob);
  const c = girar(img, graus);
  img.close();
  const out = await new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('Falha ao girar a página'))), 'image/jpeg', 0.85));
  return { blob: out, w: c.width, h: c.height };
}
