// Aba Criação: monta a Parte 1 e gera a prévia. Com `id`, edita a parte 1 destravada de um book salvo.
import { h, icon, toast } from './dom.js';
import { docField, dropzone, field } from './widgets.js';
import { importarJuntos } from './importar.js';
import { novoBook, statusDe, emParte2, bloqueioNovo } from '../book/model.js';
import { slidePanel } from './slidepanel.js';
import { listaErros } from './fluxo.js';
import { emParalelo } from '../book/paralelo.js';
import { editorFotos } from './editor.js';
import { pintor } from './thumbs.js';
import { diffParte1 } from '../book/historico.js';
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

export async function criacao(root, { go, id, motivo }) {
  const book = id ? await store.getBook(id) : novoBook();
  if (!book) return go('#/acompanhamento');
  const p1 = book.part1;
  // limite e book em andamento: avisa antes de preencher e confere de novo antes de enviar fotos
  const travaNovo = async () => bloqueioNovo((await store.listBooks()).map((l) => l.data || l), await store.getLimite(), p1.filial);
  const aviso = id ? null : await travaNovo();
  p1.assets ||= {};
  p1.pedidos ||= [];
  p1.combos ||= [];
  const antes = id ? structuredClone(p1) : null;
  const correcao = id && !motivo && book.status === 'retorno'; // devolvido pela Controladoria
  const revisoes = book.revisoes || [];
  const historico = book.historico || [];
  let fotos = []; // [{n,titulo,fotos:[{id,w,h}],destino}]; blobs em `local` até "Gerar prévia"
  // id 'mem:N' -> bytes em memória; get() devolve um Blob novo (blobs grandes e antigos podem ser descartados pelo navegador)
  const mem = new Map();
  const local = { get: (id) => { const m = mem.get(id); return m && new Blob([m.buf], { type: m.type }); }, delete: (id) => mem.delete(id) };
  let seq = 0;
  const A = p1.assets;
  const tira = (refs) => { for (const k of Object.keys(A)) A[k] = A[k].filter((r) => !refs.includes(r)); };
  const poe = (q) => { // muda de seção só as fotos em uso (as tiradas no editor não voltam); se nenhuma, todas
    const emUso = q.fotos.filter((f) => Object.values(A).some((l) => l.includes(f)));
    const l = emUso.length ? emUso : q.fotos;
    tira(l);
    l.forEach((f) => delete f.g);
    if (q.destino) A[q.destino] = [...(A[q.destino] || []), ...l];
  };
  const banco = new Set(); // toda foto já vista; o que não está em uma seção fica "não usada" no editor
  const { paint, urlOf } = pintor(book.id, local);
  // fotos já salvas, e as retiradas em destravamentos anteriores, voltam como "não usadas"
  const vistas = new Set();
  for (const parte of [p1, ...historico.map((e) => e.antes)]) {
    for (const r of Object.values(parte?.assets || {}).flat()) if (!vistas.has(r.id)) { vistas.add(r.id); banco.add(parte === p1 ? r : { ...r }); } // cópia: o editor não pode mexer no histórico
  }

  let t;
  const live = () => { clearTimeout(t); t = setTimeout(() => panel.update(), 350); }; // prévia ao vivo, com debounce
  const editar = () => {
    if (root.querySelector('.dz.busy')) return toast('Aguarde o carregamento das fotos.', true);
    Object.values(A).forEach((l) => l.forEach((r) => banco.add(r)));
    editorFotos({ book, banco: [...banco], paint, urlOf, onSave: () => { drawFotos(); drawDocs(); panel.update(); } });
  };
  const salvarTxt = correcao ? 'Reenviar para análise' : id ? 'Salvar alterações' : 'Gerar prévia';
  const panel = slidePanel({
    book, paint,
    actions: h('div.pv-acts',
      h('button.btn.big', { type: 'button', onclick: editar }, 'Editar'),
      h('button.btn.primary.big', { type: 'button', onclick: () => gerar() }, salvarTxt)),
  });
  const aside = panel.el;
  const refresh = live;

  // ---- 1. checklist
  const chkStatus = h('p.muted');
  const chkList = h('div.fotos');
  const drawFotos = () => {
    chkList.replaceChildren(...fotos.map((q) => h('div.foto-row',
      h('div', h('strong', `${q.n}. ${q.titulo}`), h('span.muted', ` · ${q.fotos.length} fotos`)),
      h('select', { onchange: (e) => { q.destino = e.target.value; poe(q); drawDocs(); panel.update(); } }, DESTINOS.map(([v, t]) => h('option', { value: v, selected: v === q.destino }, t))),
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
        fotos.forEach((q) => { tira(q.fotos); q.fotos.forEach((f) => { local.delete(f.id); banco.delete(f); }); }); // reimportação substitui
        fotos = [];
        for (const p of perguntas.filter((x) => x.fotos.length)) {
          const destino = destinoPadrao(p, usados);
          usados.add(destino);
          const refs = [];
          for (const f of p.fotos) {
            const id = `mem:${seq++}`;
            mem.set(id, { buf: await f.blob.arrayBuffer(), type: f.blob.type });
            refs.push({ id, w: f.w, h: f.h });
          }
          fotos.push({ n: p.n, titulo: p.titulo, fotos: refs, destino });
        }
        fotos.forEach(poe);
        fotos.forEach((q) => q.fotos.forEach((f) => banco.add(f)));
        chkStatus.textContent = `${perguntas.length} perguntas lidas, ${fotos.reduce((t, q) => t + q.fotos.length, 0)} fotos.`;
        drawForm();
        drawFotos();
        drawDocs();
        panel.update();
      },
    }),
    chkStatus,
    chkList,
  );

  // ---- 2. dados
  const dados = h('section.blk.dense');
  const inp = (key, o = {}) => h('input', { type: 'text', value: p1[key] || '', oninput: (e) => { p1[key] = e.target.value; live(); }, ...o });
  const drawForm = () => {
    dados.replaceChildren(
      h('h2', '2. Dados do descarte'),
      h('div.grid.g4',
        field('CD', inp('cd')), field('Filial', inp('filial')), field('Data do carregamento', inp('data', { placeholder: 'dd/mm/aaaa' })),
        field('Conferente', inp('conferente')), field('OE (ordem de embarque)', inp('oe')),
        field('NNCs (uma por linha)', h('textarea', { rows: 2, value: (p1.nncs || []).join('\n'), oninput: (e) => { p1.nncs = e.target.value.split('\n').filter(Boolean); live(); } })),
        field('Observação', h('textarea', { rows: 2, value: p1.obs || '', oninput: (e) => { p1.obs = e.target.value; live(); } }), 'w2'),
      ),
      h('fieldset.seg',
        h('legend', 'O CD tem SIF?'),
        ...[[true, 'Sim, libera pela DCPOA'], [false, 'Não, usa laudo da Qualidade']].map(([v, t]) =>
          h('label', h('input', { type: 'radio', name: 'sif', checked: p1.sif === v, onchange: () => { p1.sif = v; drawDocs(); live(); } }), t)),
      ),
    );
  };

  // ---- 3. documentos
  const docs = h('section.blk');
  const drawDocs = () => {
    const D = (key, title, hint) => docField({ bookId: book.id, assets: p1.assets, key, title, hint, onChange: () => { drawFotos(); panel.update(); } });
    docs.replaceChildren(
      h('h2', '3. Documentos'),
      importarJuntos({
        bookId: book.id, parte: 1,
        destinos: [['dcpoa', '02 · DCPOA'], ['laudo', '01 · Laudo de descarte'], ['mtr', '03 · MTR'], ['skuWms', '09 · SKU WMS'], ['histExpedicao', '10 · Histórico de expedição'], ['cartasVeiculo', '14 · Carta de veículo não rastreado']],
        onImport: (novos) => {
          for (const [k, refs] of Object.entries(novos)) A[k] = [...(A[k] || []), ...refs];
          if (novos.dcpoa && !p1.sif) { p1.sif = true; drawForm(); } // achou DCPOA: o CD tem SIF
          if (novos.laudo && !novos.dcpoa && p1.sif) { p1.sif = false; drawForm(); }
          drawDocs(); panel.update();
        },
      }),
      h('p.muted', 'Ou importe um por um. Fotos da balança e da doca são sempre separadas.'),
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
    const pedTa = h('textarea', { rows: 5, placeholder: (id ? 'Colar substitui a lista inteira. ' : '') + 'Cole do Excel: PEDIDO, NOTA FISCAL, MOTIVO, PESO, VALOR', oninput: (e) => { const v = parsePedidos(e.target.value); p1.pedidos = v.length ? v : antes?.pedidos || []; drawPrev(); live(); } });
    const comTa = h('textarea', { rows: 5, placeholder: (id ? 'Colar substitui a lista inteira. ' : '') + 'Cole do Excel: COMBO, PESO COMBO (PLT+PAPELÃO), PESO LIQ', oninput: (e) => { const v = parseCombos(e.target.value); p1.combos = v.length ? v : antes?.combos || []; drawPrev(); live(); } });
    const pv1 = h('div'); const pv2 = h('div');
    const drawPrev = () => {
      pv1.replaceChildren(prev(p1.pedidos, [['Pedido', (r) => r.pedido], ['NF', (r) => r.nf], ['Peso', (r) => fmt(r.peso)], ['Valor', (r) => 'R$ ' + fmt(r.valor)]]) || '',
        p1.pedidos.length ? h('p.muted', `Total ${fmt(p1.pedidos.reduce((t, r) => t + r.peso, 0))} kg`) : '');
      pv2.replaceChildren(prev(p1.combos, [['Combo', (r) => r.n], ['Peso combo', (r) => fmt(r.pesoCombo, 1)], ['Peso líq.', (r) => fmt(r.pesoLiq)]]) || '');
    };
    p1.resumo ||= { liquidoFaturado: 0, faturadoAnvisa: 0, dcpoaSif: 0 };
    const num3 = (k, l) => field(l, h('input', { type: 'text', inputmode: 'decimal', value: p1.resumo[k] || '', oninput: (e) => { p1.resumo[k] = num(e.target.value); live(); } }));
    tabelas.replaceChildren(
      h('h2', '4. Pedidos e combos'),
      h('div.grid2', h('div', h('h3', 'Resumo dos pedidos/NF’s'), pedTa, pv1), h('div', h('h3', 'Pesos dos combos'), comTa, pv2)),
      h('div.grid',
        field('Texto da DCPOA (slide 13)', h('input', { type: 'text', value: p1.dcpoaTexto || '', placeholder: 'DCPOA Nº … ACOBERTA SOMENTE NOTAS FISCAIS COM PRODUTOS COM ORIGEM SIF…', oninput: (e) => { p1.dcpoaTexto = e.target.value; live(); } }), 'wide'),
        num3('liquidoFaturado', 'Peso líquido faturado'), num3('faturadoAnvisa', 'Faturado ANVISA'), num3('dcpoaSif', 'DCPOA (SIF)')),
    );
    drawPrev();
  };

  // ---- gerar
  async function gerar() {
    if (!p1.oe || !p1.data) return toast('Preencha OE e data do carregamento.', true);
    const trava = id ? null : await travaNovo();
    if (trava) return toast(trava, true);
    const btn = aside.querySelector('.big.primary');
    btn.disabled = true;
    aside.inert = true; // sem edições durante o envio
    btn.textContent = 'Salvando fotos…';
    try {
      const novas = [...new Set(Object.values(A).flat())].filter((r) => r.id.startsWith('mem:'));
      await emParalelo(novas, async (r) => {
        const nome = fotos.find((q) => q.fotos.includes(r))?.n;
        const blob = local.get(r.id);
        if (!blob) throw new Error('Foto perdida: reimporte o checklist.');
        const id = await store.putAsset(book.id, blob, { w: r.w, h: r.h, name: `checklist-${nome ?? 'foto'}` });
        local.delete(r.id);
        r.id = id; // falha no meio: o que já subiu fica com id real, o resto tenta de novo
      }, (i, n) => { btn.textContent = `Salvando fotos ${i} de ${n}…`; });
      if (emParte2(book)) book.status = statusDe(book);
      book.title = `${p1.cd} ${p1.filial} · OE ${p1.oe}`;
      if (correcao) {
        const quem = (await store.getUser())?.email || 'modo local';
        book.revisoes = [...revisoes, { tipo: 'corrigido', quando: new Date().toISOString(), quem, mudancas: diffParte1(antes, p1) }];
        book.status = 'analise';
        delete book.devolucao;
      } else if (id) {
        const mudancas = diffParte1(antes, p1);
        if (!mudancas.length) { toast('Nada foi alterado.'); return go(`#/livro/${book.id}`); }
        const quem = (await store.getUser())?.email || 'modo local';
        book.historico = [...historico, { quando: new Date().toISOString(), quem, motivo, mudancas, antes }];
      }
      await store.saveBook(book);
      if (id) sessionStorage.removeItem(`destravar:${id}`);
      toast(correcao ? 'Book reenviado para a Controladoria.' : id ? 'Parte 1 salva e travada de novo.' : 'Book enviado para análise da Controladoria.');
      go(`#/livro/${book.id}`);
    } catch (e) {
      console.error(e);
      toast(e.message || String(e), true);
      aside.inert = false;
      btn.disabled = false;
      btn.textContent = salvarTxt;
    }
  }

  root.replaceChildren(
    id
      ? h('div.page-h', h('div', h('h1', `${correcao ? 'Correção do book' : 'Parte 1 destravada'} · OE ${antes.oe || ''}`), h('p.muted', correcao ? 'Ajuste o que a Controladoria marcou e reenvie.' : `Motivo: ${motivo}`)),
        h('a.btn', { href: `#/livro/${id}` }, 'Cancelar'))
      : h('div.page-h', h('h1', 'Novo book de descarte'), h('p.muted', 'Parte 1: procedimento inicial no CD.')),
    // reimportar o checklist duplicaria as fotos de um book salvo
    h('div.two', h('div.main', ...[correcao && book.devolucao ? h('section.blk.fluxo', h('h2', 'O que corrigir'), listaErros(book.devolucao)) : null, aviso ? h('section.blk.fluxo', { role: 'alert' }, h('h2', 'Ainda não dá para criar'), h('p', aviso), h('a.btn', { href: '#/acompanhamento' }, 'Ver books')) : null, id ? null : blocoChecklist, dados, docs, tabelas].filter(Boolean)), aside),
  );
  drawForm(); drawDocs(); drawTabelas(); panel.update();
}
