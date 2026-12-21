// Aba Criação: monta a Parte 1 e gera a prévia.
import { h, icon, toast } from './dom.js';
import { docField, dropzone, field } from './widgets.js';
import { novoBook, statusDe } from '../book/model.js';
import { SECOES_P1 } from '../book/slides.js';
import { parseChecklistPdf, camposDoChecklist } from '../parse/pdf.js';
import { parsePedidos, parseCombos, fmt, num } from '../parse/tables.js';
import { store } from '../store/index.js';

const DESTINOS = [
  ['fotosAntes', '06 · Antes da descaracterização'],
  ['fotosApos', '07 · Após a descaracterização'],
  ['fotosCarregamento', '08 · Carregamento'],
  ['veiculoBalanca', '04 · Veículo na balança'],
  ['veiculoDoca', '05 · Veículo na doca'],
  ['', 'Não usar'],
];

// destino padrão pelo título da pergunta do checklist
function destinoPadrao(p, usados) {
  if (/descaracteriz/i.test(p.titulo)) return 'fotosApos';
  if (/combo fechado/i.test(p.titulo)) return usados.has('fotosAntes') ? 'fotosCarregamento' : 'fotosAntes';
  if (/produtos/i.test(p.titulo)) return 'fotosAntes';
  return '';
}

export async function criacao(root, { go }) {
  const book = novoBook();
  const p1 = book.part1;
  let fotos = []; // [{n,titulo,fotos:[{blob,w,h}],destino}]
  const aside = h('aside.sum');

  const refresh = () => {
    const cont = (k) => (p1.assets[k] || []).length;
    const linhas = SECOES_P1.map((s) => [`${s.n} ${s.t}`, s.key === 'laudo' && p1.sif ? 'SIF' : cont(s.key) || '—']);
    aside.replaceChildren(
      h('h3', 'Parte 1'),
      h('dl.sum-l', linhas.map(([a, b]) => [h('dt', a), h('dd', String(b))])),
      h('dl.sum-l', [h('dt', 'Pedidos/NF'), h('dd', String(p1.pedidos.length || '—')), h('dt', 'Combos'), h('dd', String(p1.combos.length || '—'))]),
      h('button.btn.primary.big', { type: 'button', onclick: gerar }, 'Gerar prévia'),
      h('p.muted', 'A prévia entra em Acompanhamento e espera os documentos da parte 2.'),
    );
  };

  // ---- 1. checklist
  const chkStatus = h('p.muted');
  const chkList = h('div.fotos');
  const drawFotos = () => {
    chkList.replaceChildren(...fotos.map((q) => h('div.foto-row',
      h('div', h('strong', `${q.n}. ${q.titulo}`), h('span.muted', ` · ${q.fotos.length} fotos`)),
      h('select', { onchange: (e) => { q.destino = e.target.value; } }, DESTINOS.map(([v, t]) => h('option', { value: v, selected: v === q.destino }, t))),
    )));
  };
  const blocoChecklist = h('section.blk',
    h('h2', '1. Checklist do app'),
    dropzone({
      title: 'Soltar o PDF do Check List Prevenção de Perdas',
      hint: 'Data, conferente, OE, NNCs, observação e fotos entram sozinhos',
      accept: '.pdf', multiple: false,
      onFiles: async ([file], prog) => {
        const { perguntas } = await parseChecklistPdf(file, (i, n) => prog(`Lendo página ${i} de ${n}`));
        Object.assign(p1, camposDoChecklist(perguntas));
        const usados = new Set();
        fotos = perguntas.filter((p) => p.fotos.length).map((p) => {
          const destino = destinoPadrao(p, usados);
          usados.add(destino);
          return { n: p.n, titulo: p.titulo, fotos: p.fotos, destino };
        });
        chkStatus.textContent = `${perguntas.length} perguntas lidas, ${fotos.reduce((t, q) => t + q.fotos.length, 0)} fotos.`;
        drawForm();
        drawFotos();
        refresh();
      },
    }),
    chkStatus,
    chkList,
  );

  // ---- 2. dados
  const dados = h('section.blk');
  const inp = (key, o = {}) => h('input', { type: 'text', value: p1[key] || '', oninput: (e) => { p1[key] = e.target.value; }, ...o });
  const drawForm = () => {
    dados.replaceChildren(
      h('h2', '2. Dados do descarte'),
      h('div.grid',
        field('CD', inp('cd')), field('Filial', inp('filial')), field('Data do carregamento', inp('data', { placeholder: 'dd/mm/aaaa' })),
        field('Conferente', inp('conferente')), field('OE (ordem de embarque)', inp('oe')),
        field('NNCs (uma por linha)', h('textarea', { rows: 3, value: (p1.nncs || []).join('\n'), oninput: (e) => { p1.nncs = e.target.value.split('\n').filter(Boolean); } }), 'wide'),
        field('Observação', h('textarea', { rows: 3, value: p1.obs || '', oninput: (e) => { p1.obs = e.target.value; } }), 'wide'),
      ),
      h('fieldset.seg',
        h('legend', 'O CD tem SIF?'),
        ...[[true, 'Sim, libera pela DCPOA'], [false, 'Não, usa laudo da Qualidade']].map(([v, t]) =>
          h('label', h('input', { type: 'radio', name: 'sif', checked: p1.sif === v, onchange: () => { p1.sif = v; drawDocs(); refresh(); } }), t)),
      ),
    );
  };

  // ---- 3. documentos
  const docs = h('section.blk');
  const drawDocs = () => {
    const D = (key, title, hint) => docField({ bookId: book.id, assets: p1.assets, key, title, hint, onChange: refresh });
    docs.replaceChildren(
      h('h2', '3. Documentos'),
      h('div.docs',
        p1.sif ? D('dcpoa', '02 · DCPOA') : D('laudo', '01 · Laudo de descarte da Qualidade'),
        D('mtr', '03 · MTR'),
        D('veiculoDoca', '05 · Fotos do veículo na doca'),
        D('skuWms', '09 · Relatório SKU WMS (DLG0401001W)'),
        D('histExpedicao', '10 · Histórico de expedição (DLG0406005W)', 'Opcional agora; sem ele o slide fica “aguardando carregamento”'),
        D('veiculoBalanca', '04 · Fotos do veículo na balança', 'Opcional agora; sem elas o slide fica “aguardando carregamento”'),
        D('cartasVeiculo', '14 · Carta de veículo não rastreado', 'Só se o veículo não tiver rastreio'),
      ),
    );
  };

  // ---- 4. tabelas
  const tabelas = h('section.blk');
  const drawTabelas = () => {
    const prev = (rows, cols) => rows.length
      ? h('table.mini', h('thead', h('tr', cols.map((c) => h('th', c[0])))), h('tbody', rows.map((r) => h('tr', cols.map((c) => h('td', c[1](r)))))))
      : null;
    const pedTa = h('textarea', { rows: 5, placeholder: 'Cole do Excel: PEDIDO, NOTA FISCAL, MOTIVO, PESO, VALOR', oninput: (e) => { p1.pedidos = parsePedidos(e.target.value); drawPrev(); refresh(); } });
    const comTa = h('textarea', { rows: 5, placeholder: 'Cole do Excel: COMBO, PESO COMBO (PLT+PAPELÃO), PESO LIQ', oninput: (e) => { p1.combos = parseCombos(e.target.value); drawPrev(); refresh(); } });
    const pv1 = h('div'); const pv2 = h('div');
    const drawPrev = () => {
      pv1.replaceChildren(prev(p1.pedidos, [['Pedido', (r) => r.pedido], ['NF', (r) => r.nf], ['Peso', (r) => fmt(r.peso)], ['Valor', (r) => 'R$ ' + fmt(r.valor)]]) || '',
        p1.pedidos.length ? h('p.muted', `Total ${fmt(p1.pedidos.reduce((t, r) => t + r.peso, 0))} kg`) : '');
      pv2.replaceChildren(prev(p1.combos, [['Combo', (r) => r.n], ['Peso combo', (r) => fmt(r.pesoCombo, 1)], ['Peso líq.', (r) => fmt(r.pesoLiq)]]) || '');
    };
    p1.resumo ||= { liquidoFaturado: 0, faturadoAnvisa: 0, dcpoaSif: 0 };
    const num3 = (k, l) => field(l, h('input', { type: 'text', inputmode: 'decimal', value: p1.resumo[k] || '', oninput: (e) => { p1.resumo[k] = num(e.target.value); } }));
    tabelas.replaceChildren(
      h('h2', '4. Pedidos e combos'),
      h('div.grid2', h('div', h('h3', 'Resumo dos pedidos/NF’s'), pedTa, pv1), h('div', h('h3', 'Pesos dos combos'), comTa, pv2)),
      h('div.grid',
        field('Texto da DCPOA (slide 13)', h('input', { type: 'text', placeholder: 'DCPOA Nº … ACOBERTA SOMENTE NOTAS FISCAIS COM PRODUTOS COM ORIGEM SIF…', oninput: (e) => { p1.dcpoaTexto = e.target.value; } }), 'wide'),
        num3('liquidoFaturado', 'Peso líquido faturado'), num3('faturadoAnvisa', 'Faturado ANVISA'), num3('dcpoaSif', 'DCPOA (SIF)')),
    );
  };

  // ---- gerar
  async function gerar() {
    if (!p1.oe || !p1.data) return toast('Preencha OE e data do carregamento.', true);
    const btn = aside.querySelector('.big');
    btn.disabled = true;
    btn.textContent = 'Salvando fotos…';
    try {
      for (const q of fotos.filter((x) => x.destino)) {
        const refs = [];
        for (const f of q.fotos) {
          const id = await store.putAsset(book.id, f.blob, { w: f.w, h: f.h, name: `checklist-${q.n}` });
          refs.push({ id, w: f.w, h: f.h });
        }
        p1.assets[q.destino] = [...(p1.assets[q.destino] || []), ...refs];
        q.destino = ''; // já enviada: não duplica se o salvamento falhar e o usuário tentar de novo
      }
      fotos = [];
      book.status = statusDe(book);
      book.title = `${p1.cd} ${p1.filial} · OE ${p1.oe}`;
      await store.saveBook(book);
      toast('Prévia criada. O book aguarda a parte 2.');
      go(`#/livro/${book.id}`);
    } catch (e) {
      console.error(e);
      toast(e.message || String(e), true);
      btn.disabled = false;
      btn.textContent = 'Gerar prévia';
    }
  }

  root.replaceChildren(
    h('div.page-h', h('h1', 'Novo book de descarte'), h('p.muted', 'Parte 1: procedimento inicial no CD.')),
    h('div.two', h('div.main', blocoChecklist, dados, docs, tabelas), aside),
  );
  drawForm(); drawDocs(); drawTabelas(); refresh();
}
