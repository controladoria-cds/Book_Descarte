// Importação em lote: lê todos os arquivos, descobre cada página e pede conferência antes de adicionar.
import { emParalelo } from '../book/paralelo.js';
import { h, toast } from './dom.js';
import { dropzone } from './widgets.js';
import { lerPaginas } from '../parse/pdf.js';
import { classificar } from '../parse/classify.js';
import { acharCdf } from '../parse/cdf.js';
import { abrirOcr, girarBlob } from '../parse/ocr.js';
import { store } from '../store/index.js';

const planilha = (f) => /\.(xlsx|xls|csv)$/i.test(f.name);

/** destinos = [[key, rótulo]]; onImport({key: [refs]}); onDlg(file) recebe planilhas (parte 2). */
export function importarJuntos({ bookId, parte, destinos, onImport, onDlg }) {
  return h('div.juntos', dropzone({
    title: 'Importar todos os documentos de uma vez',
    hint: `PDFs e imagens${onDlg ? ' e a planilha do DLG' : ''}. O site identifica cada página e você confere.`,
    accept: `.pdf,image/*${onDlg ? ',.xlsx,.xls,.csv' : ''}`,
    onFiles: async (files, prog) => {
      for (const f of files.filter(planilha)) {
        if (onDlg) await onDlg(f);
        else toast(`${f.name}: planilha não entra aqui.`, true);
      }
      const paginas = [];
      for (const f of files.filter((x) => !planilha(x))) paginas.push(...(await lerPaginas(f, (i, n) => prog(`${f.name}: página ${i}/${n}`))));
      if (!paginas.length) return;
      await reconhecer(paginas, prog);
      const escolhas = classificar(paginas, parte, destinos.map(([k]) => k));
      const itens = paginas.flatMap((p, i) => {
        const { destino, foto } = escolhas[i];
        const imgs = foto && p.fotos.length ? p.fotos : [p];
        return imgs.map((im, j) => ({ blob: im.blob, w: im.w, h: im.h, destino, texto: p.texto, nome: `${p.arquivo} · pág. ${p.n}${imgs.length > 1 ? ` · foto ${j + 1}` : ''}` }));
      });
      const ok = await revisar(itens, destinos);
      if (!ok) return;
      const novos = {};
      const marcados = itens.filter((x) => x.destino);
      const ids = await emParalelo(marcados, (it) => store.putAsset(bookId, it.blob, { name: it.nome, w: it.w, h: it.h }), (i, t) => prog(`Salvando ${i} de ${t}…`));
      marcados.forEach((it, i) => (novos[it.destino] ||= []).push({ id: ids[i], w: it.w, h: it.h }));
      const n = marcados.length;
      // o número do CDF vem da página do certificado; se não estiver lá, de qualquer outra
      const texto = (lista) => lista.map((p) => p.texto).join('\n'); // só o que a pessoa manteve na conferência
      onImport(novos, parte === 2 ? acharCdf(texto(marcados.filter((x) => x.destino === 'certificado'))) || acharCdf(texto(marcados)) : '');
      toast(`${n} ${n === 1 ? 'página adicionada' : 'páginas adicionadas'}.`);
    },
  }));
}

// página sem texto = escaneada: OCR, e já deixa em pé
async function reconhecer(paginas, prog) {
  const escaneadas = paginas.filter((p) => p.texto.length < 40);
  if (!escaneadas.length) return;
  let ocr;
  try {
    prog('Preparando a leitura das páginas escaneadas…');
    ocr = await abrirOcr();
    for (const [i, p] of escaneadas.entries()) {
      prog(`Lendo página escaneada ${i + 1} de ${escaneadas.length}`);
      const r = await ocr.ler(p.blob);
      p.texto = r.texto;
      if (r.graus) Object.assign(p, await girarBlob(p.blob, r.graus));
    }
  } catch (e) {
    console.error(e); // sem OCR a importação segue; o usuário escolhe o destino na conferência
    toast('Não consegui ler as páginas escaneadas. Confira o destino de cada uma.', true);
  } finally { await ocr?.fechar(); }
}

/** Importação de um documento só: lê os arquivos (com OCR se for escaneado) atrás do CDF. */
export async function lerCdf(files, prog) {
  const paginas = [];
  for (const f of files) paginas.push(...(await lerPaginas(f, (i, n) => prog(`${f.name}: procurando o nº do CDF ${i}/${n}`))));
  await reconhecer(paginas, prog);
  return acharCdf(paginas.map((p) => p.texto).join('\n'));
}

function revisar(itens, destinos) {
  return new Promise((resolve) => {
    const urls = itens.map((it) => URL.createObjectURL(it.blob));
    const total = h('p.muted');
    const add = h('button.btn.primary', { type: 'button', onclick: () => fim(true) });
    const conta = () => {
      const n = itens.filter((x) => x.destino).length;
      total.textContent = `${n} de ${itens.length} entram no book. Confira o destino de cada página.`;
      add.textContent = `Adicionar ${n}`;
      add.disabled = !n;
    };
    const dlg = h('dialog.rev', { 'aria-label': 'Conferir documentos' },
      h('header', h('div', h('h2', 'Conferir documentos'), total)),
      h('ul', itens.map((it, i) => {
        const li = h('li' + (it.destino ? '' : '.fora'),
          h('a', { href: urls[i], target: '_blank', rel: 'noopener', title: 'Ampliar' }, h('img', { src: urls[i], alt: it.nome })),
          h('span.muted', it.nome),
          h('select', { 'aria-label': `Destino de ${it.nome}`, onchange: (e) => { it.destino = e.target.value; li.classList.toggle('fora', !it.destino); conta(); } },
            [...destinos, ['', 'Não usar']].map(([v, t]) => h('option', { value: v, selected: v === it.destino }, t))));
        return li;
      })),
      h('footer', h('button.btn', { type: 'button', onclick: () => fim(false) }, 'Cancelar'), add),
    );
    const fim = (ok) => { window.removeEventListener('hashchange', sai); dlg.close(); dlg.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); resolve(ok); };
    const sai = () => fim(false);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (confirm('Descartar esta importação?')) fim(false); });
    window.addEventListener('hashchange', sai);
    conta();
    document.body.append(dlg);
    dlg.showModal();
  });
}
