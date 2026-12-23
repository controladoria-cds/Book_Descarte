// Contrato central: book (dados) -> lista de slides (modelo neutro).
// Renderizadores (canvas/PDF e PPTX) consomem só o que sai de buildSlides().
// Base de coordenadas dos renderizadores: 1280x720.
import checklists from './checklists.json' with { type: 'json' };
import { calcMemorial } from './memorial.js';

export const SECOES_P1 = [
  { key: 'laudo', n: '01', t: 'Laudo de descarte da Qualidade' },
  { key: 'dcpoa', n: '02', t: 'DCPOA' },
  { key: 'mtr', n: '03', t: 'MTR' },
  { key: 'veiculoBalanca', n: '04', t: 'Fotos do Veículo na Balança', pend: 'AGUARDANDO CARREGAMENTO' },
  { key: 'veiculoDoca', n: '05', t: 'Fotos do Veículo na Doca' },
  { key: 'fotosAntes', n: '06', t: 'Fotos dos produtos antes da Descaracterização' },
  { key: 'fotosApos', n: '07', t: 'Fotos dos produtos após a Descaracterização' },
  { key: 'fotosCarregamento', n: '08', t: 'Fotos do Carregamento' },
  { key: 'skuWms', n: '09', t: 'Relatório PESQUISA DE SKU WMS - DLG0401001W' },
  { key: 'histExpedicao', n: '10', t: 'HISTÓRICO EXPEDIÇÃO – DLG0406005W', pend: 'AGUARDANDO CARREGAMENTO' },
];
export const SECOES_P2 = [
  { key: 'certificado', n: '01', t: 'Certificação de Destinação Final' },
  { key: 'fotosDestino', n: '02', t: 'Fotos no destino final' },
  { key: 'docsAssinados', n: '03', t: 'Documentação Assinada pelo Destinatário' },
  { key: 'ticket', n: '04', t: 'Ticket de Pesagem do Destinatário' },
  { key: 'rastreabilidade', n: '05', t: 'Rastreabilidade de todo trajeto (chegada na origem até liberação no destino)', pend: 'AGUARDANDO DESCARGA ATERRO' },
];

export const SIF_TEXTO = 'A FILIAL POSSUI SIF PORTANTO O PROCESSO SERÁ LIBERADO ATRAVÉS DA DCPOA';
export const POR_SLIDE = 4; // fotos por slide (retrato, lado a lado)

const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const ids = (v) => (v || []).map((x) => (typeof x === 'string' ? { id: x } : x));

// Junta fotos seguidas com o mesmo `g` (slide definido no editor); sem `g`, de 4 em 4.
export function grupos(lista) {
  const out = [];
  for (const r of ids(lista)) {
    const u = out.at(-1);
    if (u && u[0].g === r.g && u.length < POR_SLIDE) u.push(r);
    else out.push([r]);
  }
  return out;
}

function imagens(titulo, lista, per = POR_SLIDE, key) {
  return (per === POR_SLIDE ? grupos(lista) : chunk(ids(lista), per)).map((images) => ({ kind: 'images', title: titulo, images, key }));
}
function secao(s, assets, extra = {}) {
  const lista = ids(assets[s.key]);
  const titulo = `${s.n} - ${s.t}`;
  if (lista.length) return imagens(titulo, lista, extra.per, s.key);
  if (extra.skip) return [];
  return [{ kind: 'message', title: titulo, text: s.pend || 'AGUARDANDO DOCUMENTO', key: s.key }];
}

export function buildSlides(book) {
  const p1 = book.part1 || {};
  const p2 = book.part2 || {};
  const a1 = p1.assets || {};
  const a2 = p2.assets || {};
  const out = [];

  out.push({ kind: 'cover', filial: `${p1.cd || ''} – Filial ${p1.filial || ''}`.trim(), data: `Data: ${p1.data || ''}` });

  // Check list 1ª etapa
  let n = 1;
  // check lists e o aviso de SIF são os "Slides Informativos": a pessoa pode deixar de fora
  const info = !book.semInformativos;
  for (const grupo of info ? checklists.etapa1 : []) {
    out.push({ kind: 'checklist', title: 'Check List 1° Etapa Documentação', items: grupo, start: n });
    n += grupo.length;
  }

  // 01 laudo
  const laudo = SECOES_P1[0];
  if (p1.sif) { if (info) out.push({ kind: 'message', title: `${laudo.n} - ${laudo.t}`, text: SIF_TEXTO }); } // só texto: também é informativo
  else out.push(...secao(laudo, a1));
  // 02 DCPOA (só com SIF), 03 MTR
  if (p1.sif) out.push(...secao(SECOES_P1[1], a1, { per: 1 }));
  out.push(...secao(SECOES_P1[2], a1, { per: 1 }));
  // 04..10
  out.push(...secao(SECOES_P1[3], a1));
  out.push(...secao(SECOES_P1[4], a1));
  out.push(...secao(SECOES_P1[5], a1));
  out.push(...secao(SECOES_P1[6], a1));
  out.push(...secao(SECOES_P1[7], a1));
  out.push(...secao(SECOES_P1[8], a1, { per: 1 }));
  out.push(...secao(SECOES_P1[9], a1, { per: 1 }));

  // 11 memorial (automático a partir do DLG de pesagem, parte 2)
  const memorial = calcMemorial(p2.dlg, p1.pedidos, p1.combos);
  const t11 = '11 - Relatório HISTÓRICO DE PESAGEM YARD - DLG0501107W';
  out.push(memorial
    ? { kind: 'memorial', title: t11, ...memorial }
    : { kind: 'message', title: t11, text: 'AGUARDANDO PESAGEM' });

  // 13 resumo pedidos (assinatura só no fim do processo, na 2ª etapa)
  out.push(...pedidosSlides(p1));

  // 14 carta veículo não rastreado (opcional)
  out.push(...imagens('14 - carta de veículo não rastreado', a1.cartasVeiculo, 1, 'cartasVeiculo'));

  // ---- Parte 2 ----
  const temP2 = Object.values(a2).some((v) => v && v.length) || p2.dlg;
  if (temP2 || book.status !== 'previa') {
    if (info) out.push({ kind: 'checklist', title: 'Check List 02° Etapa Documentação', items: checklists.etapa2[0], start: 1 });
    out.push(...secao(SECOES_P2[0], a2, { per: 1 }));
    out.push(...secao(SECOES_P2[1], a2));
    out.push(...secao(SECOES_P2[2], a2, { per: 1 }));
    const t4 = `${SECOES_P2[3].n} - ${SECOES_P2[3].t}`;
    const ticket = ids(a2.ticket);
    const legenda = p2.legendaTicket || '';
    if (ticket.length) ticket.forEach((im, i) => out.push({ kind: 'images', title: t4, images: [im], caption: i === ticket.length - 1 ? legenda : '' }));
    else out.push({ kind: 'message', title: t4, text: 'AGUARDANDO DESCARGA ATERRO' });
    out.push(...secao(SECOES_P2[4], a2, { per: 1 }));
    out.push({ kind: 'signatures', title: '06 – Assinaturas 02° Etapa', labels: checklists.assinaturas });
  }
  return out.map((s, i) => ({ ...s, page: i + 1 }));
}

const POR_PAG_PED = 14; // linhas de pedido por slide

function pedidosSlides(p1) {
  const rows = p1.pedidos || [];
  const peso = rows.reduce((t, r) => t + (+r.peso || 0), 0);
  const valor = rows.reduce((t, r) => t + (+r.valor || 0), 0);
  const pags = chunk(rows, POR_PAG_PED);
  if (!pags.length) pags.push([]);
  return pags.map((pg, i) => ({
    kind: 'pedidos',
    title: '13 - Resumo dos Pedidos/NF’s',
    rows: pg,
    ultima: i === pags.length - 1, // total, DCPOA e resumo só no último slide
    totalPeso: peso,
    totalValor: valor,
    dcpoaTexto: i === pags.length - 1 ? p1.dcpoaTexto || '' : '',
    resumo: i === pags.length - 1 && p1.resumo && Object.values(p1.resumo).some((v) => +v) ? p1.resumo : null, // {liquidoFaturado, faturadoAnvisa, dcpoaSif}
  }));
}
