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
export const statusDe = (b) => (faltaP2(b).length ? 'aguardando' : 'completo');
export const STATUS_TXT = { analise: 'Aguardando Análise Controladoria', retorno: 'Retorno Logística', assinatura: 'Aguardando assinatura', aguardando: 'Aguardando parte 2', completo: 'Completo' };
// parte 2 (e o cálculo aguardando/completo) só depois que a assinatura voltou
export const emParte2 = (b) => b.status === 'aguardando' || b.status === 'completo';
