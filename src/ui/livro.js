// Book aberto: Parte 1 travada (só leitura) + lançamento da Parte 2 + prévia/exportação.
import { h, icon, download, toast } from './dom.js';
import { dropzone, docField, field } from './widgets.js';
import { importarJuntos, lerCdf } from './importar.js';
import { pode } from './perfis.js';
import { blocoFluxo, blocoRevisoes } from './fluxo.js';
import { store } from '../store/index.js';
import { emParte2, STATUS_TXT, progressoP2, faltaP2 } from '../book/model.js';
import { SECOES_P1, buildSlides } from '../book/slides.js';
import { calcMemorial } from '../book/memorial.js';
import { partesObs } from '../book/obs.js';
import { parseDlg, fmt } from '../parse/tables.js';
import { slideToCanvas } from '../book/render-canvas.js';
import { makeEnv } from '../book/assets.js';
import { exportPdf, exportPptxBook, nomeArquivo } from '../book/export.js';
import { botaoInformativos } from './slidepanel.js';

export async function livro(root, { go, id, user }) {
  const book = await store.getBook(id);
  if (!book) { root.replaceChildren(h('p', 'Book não encontrado.'), h('a', { href: '#/acompanhamento' }, 'Voltar')); return; }
  const parte2Aberta = emParte2(book);
  const edita = pode(user, 'criar') && ['aguardando', 'retorno2'].includes(book.status); // enviada para análise, trava
  // quem pode gravar algo no book nesta etapa (o banco confere de novo)
  const grava = pode(user, 'destravar') || pode(user, ['analise', 'assinatura', 'analise2', 'assinatura2'].includes(book.status) ? 'analisar' : 'criar');
  const p1 = book.part1;
  const p2 = (book.part2 ||= { assets: {} });
  p2.assets ||= {};

  const salvo = h('span.muted.saved', '');
  let t;
  let fila = Promise.resolve(); // um salvamento por vez: dois juntos dariam falso "alterado por outra pessoa"
  const salvar = () => {
    clearTimeout(t);
    drawFluxo(); // o botão de enviar libera quando nada mais falta
    salvo.textContent = 'Salvando…';
    t = setTimeout(() => { fila = fila.then(async () => {
      try { await store.saveBook(book); salvo.textContent = 'Salvo'; drawHead(); drawFluxo(); drawMemorial(); drawSlides(); }
      catch (e) { toast(e.message || String(e), true); salvo.textContent = 'Erro ao salvar'; }
    }); }, 400);
  };

  // ---- cabeçalho
  const head = h('div.page-h');
  // o bloco do fluxo segue o status: a parte 2 completa (ou incompleta) muda o que aparece
  const fluxo = h('div');
  let desenhado;
  const drawFluxo = () => {
    const chave = `${book.status}|${faltaP2(book).map((i) => i.key)}`;
    if (desenhado === chave) return;
    desenhado = chave;
    const bloco = blocoFluxo({ book, user, mover, exclusao });
    fluxo.hidden = !bloco;
    fluxo.replaceChildren(...(bloco ? [bloco] : []));
  };
  const drawHead = () => {
    const p = progressoP2(book);
    head.replaceChildren(
      h('div', h('a.back', { href: '#/acompanhamento' }, icon('back', 16), 'Books'), h('h1', `${p1.cd} · ${p1.filial} — OE ${p1.oe}`),
        h('p.muted', `${STATUS_TXT[book.status] || book.status}${emParte2(book) ? ` · parte 2: ${p.feitos} de ${p.total}` : ''} · `, salvo)),
      h('div.acts', btn('PPTX', 'download', onPptx), btn('PDF', 'download', onPdf)),
    );
  };
  const btn = (t, ic, fn) => h('button.btn', { type: 'button', onclick: (e) => fn(e.currentTarget) }, icon(ic), t);
  async function runExport(b, label, fn, ext) {
    const old = b.lastChild.textContent;
    b.disabled = true;
    try {
      const blob = await fn((i, n) => { b.lastChild.textContent = `${i}/${n}`; });
      download(blob, nomeArquivo(book, ext));
      return true;
    } catch (e) { console.error(e); toast(`${label}: ${e.message || e}`, true); return false; }
    finally { b.disabled = false; b.lastChild.textContent = old; }
  }
  const onPptx = (b) => runExport(b, 'PPTX', () => (b.lastChild.textContent = '…', exportPptxBook(book)), 'pptx');
  const onPdf = (b) => runExport(b, 'PDF', (prog) => exportPdf(book, prog), 'pdf');

  // ---- parte 1 (travada)
  function destravar() {
    const box = h('div.unlock');
    const fechado = () => box.replaceChildren(h('button.btn', { type: 'button', onclick: aberto }, 'Destravar parte 1'));
    const aberto = () => {
      const motivo = h('textarea', { rows: 2, required: true });
      box.replaceChildren(h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          if (motivo.value.trim().length < 5) return toast('Escreva o motivo do destravamento.', true);
          sessionStorage.setItem(`destravar:${book.id}`, motivo.value.trim());
          go(`#/editar/${book.id}`);
        },
      }, field('Motivo do destravamento', motivo),
      h('div.acts', h('button.btn.primary', { type: 'submit' }, 'Destravar'), h('button.btn', { type: 'button', onclick: fechado }, 'Cancelar'))));
      motivo.focus();
    };
    fechado();
    return box;
  }
  const historico = (book.historico || []).length ? h('section.blk',
    h('h2', 'Histórico de alterações'),
    h('ol.hist', [...book.historico].reverse().map((e) => h('li',
      h('strong', e.motivo), h('span.muted', ` · ${new Date(e.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · ${e.quem}`),
      h('ul', e.mudancas.map((m) => h('li', m))))))) : null;
  const SITUACAO1 = { analise: 'Aguardando Análise', retorno: 'Retorno Logística', assinatura: 'Aguardando Assinatura' };
  const resumo1 = h('section.blk.locked',
    h('h2', icon('lock', 16), `Primeira Parte: ${SITUACAO1[book.status] || 'Aprovada'}`),
    pode(user, 'destravar') && book.status !== 'completo' ? destravar() : null,
    h('dl.kv',
      ...[['Data do carregamento', p1.data], ['Conferente', p1.conferente], ['OE', p1.oe], ['NNCs', (p1.nncs || []).join(' · ')], ['SIF', p1.sif ? 'Sim, DCPOA' : 'Não, laudo da Qualidade'],
        ['Pedidos/NF', p1.pedidos?.length ? `${p1.pedidos.length} (${fmt(p1.pedidos.reduce((t, r) => t + r.peso, 0))} kg)` : '—'], ['Combos', p1.combos?.length || '—']]
        .flatMap(([k, v]) => [h('dt', k), h('dd', String(v ?? '—'))])),
    p1.obs ? h('div.obs', h('h3', 'Observação'), partesObs(p1.obs).map((b) => (b.pares
      ? h('dl.kv', b.pares.flatMap(([k, v]) => [h('dt', k), h('dd', v)]))
      : h('p', b.texto)))) : null,
  );

  // ---- parte 2
  const memo = h('div.memo');
  const drawMemorial = () => {
    const m = calcMemorial(p2.dlg, p1.pedidos, p1.combos);
    if (!m) return memo.replaceChildren();
    const L = (k, v, bad) => [h('dt', k), h('dd' + (bad ? '.bad' : ''), v)];
    memo.replaceChildren(h('h3', 'Memória de cálculo'), h('dl.kv.tight',
      ...L('Peso carregado', `${fmt(m.top.carregado)} kg`), ...L('Divergência', `${fmt(m.top.div)} kg`, Math.abs(m.top.div) > 0.005),
      ...L('Pallet/combo', `${fmt(m.real.palletCombo, 1)} kg`), ...L('Líquido dos pedidos', `${fmt(m.real.liqPedidos)} kg`),
      ...L('Divergência real', `${fmt(m.real.div)} kg`, Math.abs(m.real.div) > 0.005)));
    if (!p1.combos?.length || !p1.pedidos?.length) memo.append(h('p.muted', 'Sem combos ou pedidos na parte 1: a divergência real fica incompleta.'));
  };
  const dlgBox = h('div.doc');
  const drawDlg = (rows) => {
    const escolha = rows && rows.length > 1
      ? h('select', { 'aria-label': 'Linha do DLG', onchange: (e) => { p2.dlg = rows[e.target.value]; salvar(); drawDlg(rows); } },
        rows.map((r, i) => h('option', { value: i, selected: r === p2.dlg || (p2.dlg && r.placa === p2.dlg.placa && r.abertura === p2.dlg.abertura) }, `${r.placa} · OE ${r.oe || r.carga} · ${fmt(r.abertura, 0)} → ${fmt(r.fechamento, 0)}`)))
      : null;
    dlgBox.replaceChildren(...[
      h('div.doc-h', h('span.doc-t', 'DLG de pesagem (DLG0501107W)'), p2.dlg ? h('span.doc-n', h('span.placa', p2.dlg.placa), `OE ${p2.dlg.oe || p2.dlg.carga}`) : h('span.doc-n.off', 'pendente')),
      dropzone({
        compact: true, accept: '.xlsx,.xls,.csv', multiple: false,
        title: p2.dlg ? 'Trocar o DLG' : 'Soltar a planilha do DLG', hint: 'Mesmo padrão da aba Base da memória de cálculo',
        onFiles: async ([f]) => escolheDlg(await parseDlg(f)),
      }),
      escolha,
    ].filter((x, i) => x && (edita || i === 0)));
  };
  const D2 = (key, title, hint, assets = p2.assets, semLimpar) => docField({ bookId: book.id, assets, key, title, hint, onChange: salvar, locked: !edita, semLimpar, aoEnviar: key === 'certificado' ? async (files, prog) => preencheCdf(await lerCdf(files, prog)) : undefined });
  const escolheDlg = (rows) => { // uma ou várias linhas: fica a da OE/carga deste book
    const meu = rows.filter((r) => (p1.oe && String(r.oe) === String(p1.oe)) || (p1.carga && String(r.carga) === String(p1.carga)));
    p2.dlg = (meu.length ? meu : rows)[0];
    if (!meu.length && rows.length > 1) toast('Nenhuma linha com a OE deste book. Escolha a linha certa.', true);
    salvar();
    drawDlg(meu.length > 1 ? meu : rows);
  };
  const campos = {};
  const legenda = () => { p2.legendaTicket = `MTR Nº ${p2.mtrNum || '—'} O CERTIFICADO DE DESTINAÇÃO FINAL Nº ${p2.certNum || '—'} É AJUSTADO A QUANTIDADE CONFORME O PESO LIQUIDO DA CARGA NA BALANÇA DO ATERRO. SOMANDO OS PESOS BRUTO DOS COMBOS.`; };
  const nums = () => {
    const mk = (k, label) => field(label, campos[k] = h('input', { type: 'text', value: p2[k] || '', disabled: !edita, oninput: (e) => { p2[k] = e.target.value; legenda(); salvar(); } }));
    return h('div.grid', mk('mtrNum', 'MTR nº (legenda do ticket)'), mk('certNum', 'Certificado de destinação nº'));
  };
  // o número do CDF lido do documento nunca sobrescreve o que a pessoa digitou
  const preencheCdf = (cdf) => {
    if (cdf && p2.certNum && cdf !== p2.certNum) return toast(`O documento traz o CDF ${cdf}, diferente do digitado. Confira.`, true);
    if (!cdf || p2.certNum) return;
    p2.certNum = campos.certNum.value = cdf;
    legenda(); salvar(); toast(`CDF ${cdf} preenchido.`);
  };
  const faltaPend = ['veiculoBalanca', 'histExpedicao'].filter((k) => !(p1.assets[k] || []).length);
  const docs2 = h('div.docs');
  const drawDocs2 = () => docs2.replaceChildren(dlgBox, D2('certificado', 'Certificado de destinação final'), D2('fotosDestino', 'Fotos no destino final'), D2('docsAssinados', 'Documentos assinados (DCPOA, NF…)'),
    D2('ticket', 'Ticket de pesagem do destinatário'), D2('rastreabilidade', 'Rastreabilidade do trajeto'));
  drawDocs2();
  const juntos = edita ? importarJuntos({
    bookId: book.id, parte: 2,
    destinos: [['docsAssinados', 'Documentos assinados'], ['certificado', 'Certificado de destinação'], ['fotosDestino', 'Fotos no destino'], ['ticket', 'Ticket de pesagem'], ['rastreabilidade', 'Rastreabilidade']],
    onDlg: async (f) => escolheDlg(await parseDlg(f)),
    onImport: (novos, cdf) => {
      for (const [k, refs] of Object.entries(novos)) p2.assets[k] = [...(p2.assets[k] || []), ...refs];
      drawDocs2(); preencheCdf(cdf); salvar();
    },
  }) : h('p.muted', ['aguardando', 'retorno2'].includes(book.status) ? 'Seu perfil não lança a parte 2.' : 'Parte 2 enviada: somente leitura.');
  const SITUACAO2 = { analise2: 'Aguardando Análise', retorno2: 'Retorno Logística', assinatura2: 'Aguardando Assinatura', completo: 'Aprovada' };
  const parte2 = !parte2Aberta
    ? h('section.blk.locked', h('h2', icon('lock', 16), 'Segunda Parte: Aguardando'), h('p.muted', 'Libera depois que o book for aprovado e a assinatura voltar.'))
    : h('section.blk',
    h('h2', SITUACAO2[book.status] ? `Segunda Parte: ${SITUACAO2[book.status]}` : 'Parte 2 — documentos pós-descarte'),
    juntos,
    edita ? h('p.muted', 'Ou importe um por um.') : null,
    docs2,
    nums(),
    memo,
    faltaPend.length && edita ? h('div', h('h3', 'Pendências do carregamento (slides “aguardando”)'),
      h('div.docs', faltaPend.map((k) => D2(k, SECOES_P1.find((s) => s.key === k).t, 'Só preenche o espaço vazio; o resto da parte 1 não muda', p1.assets, true)))) : null,
  );

  // ---- etapa do fluxo
  const mover = async (status, registro, devolucao) => {
    if (root.querySelector('.dz.busy')) return toast('Aguarde o fim da importação.', true);
    root.inert = true;
    try {
      clearTimeout(t); // o que está pendente vai junto nesta gravação
      await fila;
      const novo = { ...book, status, revisoes: [...(book.revisoes || []), registro] };
      if (devolucao) novo.devolucao = devolucao; else delete novo.devolucao;
      await store.saveBook(novo);
      toast(STATUS_TXT[status]);
    } catch (e) { toast(e.message || String(e), true); root.inert = false; return salvar(); } // não perde o que estava por gravar
    root.inert = false;
    await livro(root, { go, id, user });
  };

  // pedido de exclusão de book completo
  const gravaPedido = async (pedido, msg) => {
    try {
      clearTimeout(t);
      await fila;
      const novo = { ...book };
      if (pedido) novo.exclusao = pedido; else delete novo.exclusao;
      await store.saveBook(novo);
      toast(msg);
    } catch (e) { toast(e.message || String(e), true); }
    await livro(root, { go, id, user });
  };
  const exclusao = {
    baixar: onPdf,
    pedir: () => gravaPedido({ quem: user.email, quando: new Date().toISOString() }, 'Pedido enviado ao administrador.'),
    recusar: () => gravaPedido(null, 'Pedido recusado.'),
    aprovar: async () => {
      if (!confirm(`Excluir de vez o book OE ${p1.oe}? Fotos, documentos e histórico não voltam.`)) return;
      try { await store.deleteBook(book.id); toast('Book excluído.'); go('#/acompanhamento'); }
      catch (e) { toast(e.message || String(e), true); }
    },
  };

  // ---- slides
  let io;
  const strip = h('div.strip');
  const big = h('div.bigpv');
  const drawSlides = () => {
    const slides = buildSlides(book);
    // cada desenho tem seu próprio ambiente: bitmaps não podem ser liberados enquanto outro slide usa
    const render = async (el, s, w) => {
      const env = makeEnv(book.id);
      try { el.replaceChildren(await slideToCanvas(s, env, w)); } finally { env.release(); }
    };
    big.replaceChildren(h('p.muted', 'Clique num slide para ampliar.'));
    io?.disconnect();
    io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { io.unobserve(e.target); render(e.target, e.target._s, 320); }
    }), { rootMargin: '200px' });
    strip.replaceChildren(...slides.map((s) => {
      const el = h('button.thumb', { type: 'button', 'aria-label': `Slide ${s.page}: ${s.title || 'capa'}`, onclick: async () => { await render(big, s, 1280); } });
      el._s = s;
      io.observe(el);
      return el;
    }));
    slidesH.textContent = `Prévia do book · ${slides.length} slides`;
  };
  const slidesH = h('h2', 'Prévia do book');

  root.replaceChildren(head, h('div.livro', h('div.main', ...[fluxo, resumo1, parte2, blocoRevisoes(book), historico].filter(Boolean)), h('div.main', h('section.blk', slidesH, grava ? botaoInformativos(book, salvar) : null, big, strip))));
  drawHead(); drawFluxo(); drawDlg(); drawMemorial(); drawSlides();
}
