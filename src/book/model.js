export const P2_ITENS = [
  { key: 'dlg', t: 'DLG de pesagem' },
  { key: 'certificado', t: 'Certificado de destinação final' },
  { key: 'fotosDestino', t: 'Fotos no destino final' },
  { key: 'docsAssinados', t: 'Documentos assinados' },
  { key: 'ticket', t: 'Ticket de pesagem' },
  { key: 'rastreabilidade', t: 'Rastreabilidade' },
];

export const novoBook = () => ({
  id: crypto.randomUUID(),
  status: 'analise',
  part1: { cd: 'CD ITAJAÍ', filial: '573', sif: true, assets: {}, pedidos: [], combos: [], resumo: null },
  part2: { assets: {} },
});

const tem = (b, k) => (k === 'dlg' ? !!b.part2?.dlg : (b.part2?.assets?.[k] || []).length > 0);

export function faltaP2(b) {
  return P2_ITENS.filter((i) => !tem(b, i.key));
}
export const progressoP2 = (b) => ({ feitos: P2_ITENS.length - faltaP2(b).length, total: P2_ITENS.length });
// com tudo preenchido espera a assinatura final; completo não volta atrás
export const statusDe = (b) => (b.status === 'completo' ? 'completo' : faltaP2(b).length ? 'aguardando' : 'assinatura2');
export const STATUS_TXT = { analise: 'Aguardando Análise Controladoria', retorno: 'Retorno Logística', assinatura: 'Aguardando assinatura', aguardando: 'Aguardando parte 2', assinatura2: 'Aguardando assinatura final', completo: 'Completo' };
// parte 2 (e o cálculo aguardando/completo) só depois que a assinatura voltou
export const emParte2 = (b) => ['aguardando', 'assinatura2', 'completo'].includes(b.status);

export const LIMITE_PADRAO = 3;
const finalizado = (b) => b.status === 'assinatura2' || b.status === 'completo';
/** Por que não dá para criar book agora (o banco confere de novo); null = pode. */
export function bloqueioNovo(books, limite, filial) {
  if (books.filter(finalizado).length >= limite) return `Limite de ${limite} books finalizados. A Controladoria precisa baixar um deles e pedir a exclusão.`;
  const aberto = books.find((b) => !finalizado(b) && b.part1?.filial === filial);
  if (aberto) return `A filial ${filial} já tem um book em andamento (OE ${aberto.part1.oe || '—'}). Finalize-o antes de criar outro.`;
  return null;
}
