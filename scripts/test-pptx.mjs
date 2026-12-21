// Gera out/teste.pptx com todos os kinds. Rodar na raiz: node scripts/test-pptx.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { buildSlides } from '../src/book/slides.js';
import { exportPptx } from '../src/book/export-pptx.js';

const jpg = await readFile('public/assets/cover-bg.jpg');
const dataUrl = `data:image/jpeg;base64,${jpg.toString('base64')}`;
const resolveImage = async () => ({ dataUrl, w: 1920, h: 1080 });
const A = (n) => Array.from({ length: n }, (_, i) => `img${i}`);
const book = {
  status: 'final',
  part1: {
    cd: 'CD ITAJAÍ', filial: '573', data: '28/09/2026', sif: true,
    assets: { laudo: A(1), dcpoa: A(1), mtr: A(1), veiculoBalanca: A(2), fotosAntes: A(3), fotosApos: A(4), fotosCarregamento: A(5), skuWms: A(1) },
    pedidos: [
      { pedido: '11705', nf: '1499134', motivo: '15 - Logística - Avarias por danos na movimentação dos CDs - SIF - PRODUTO AVARIADO DURANTE O PROCESSO LOGÍSTICO - NNC 504147 - ORIGEM 573(ITAJAÍ-SC)', peso: 503.82, valor: 5365.68 },
      { pedido: '11703', nf: '1499133', motivo: '15 - Logística - Avarias por danos na movimentação dos CDs - ANVISA - PRODUTO AVARIADO DURANTE O PROCESSO LOGÍSTICO - NNC 504147 - ORIGEM 573(ITAJAÍ-SC)', peso: 227.04, valor: 2060.19 },
      { pedido: '11702', nf: '1499132', motivo: '14 - Logística – Avaria de Origem Fabril - PRODUTO SEM VACUO - NNC DA ANOMALIA Nº 501462 - NNC DESCARTE Nº 503924 - ORIGEM 228 (FAB. DOURADOS)', peso: 15, valor: 164.02 },
      { pedido: '11698', nf: '1499131', motivo: '14 - Logística – Avaria de Origem Fabril - PRODUTO FORA DO PADRÃO DE QUALIDADE - NNC DESCARTE Nº 503807 - ORIGEM 572(FAB. FATIADOS - ITAJAÍ)', peso: 2434.2, valor: 35174.87 },
      { pedido: '11711', nf: '1499135', motivo: 'DESCARTE DE PEÇAS(PRODUTO) LOCALIZADA NA CAMARA DURANTE ROTINA DE LIMPEZA E ORGANIZAÇÃO. (OPERAÇÃO 130-REMESSA DE RESIDUOS)', peso: 169.74, valor: 169.74 },
    ],
    dcpoaTexto: 'DCPOA Nº 006542/3403/26  ACOBERTA SOMENTE NOTAS FISCAS COM PRODUTOS COM ORIGEM SIF.\nNOTAS FISCAIS Nº 1499134 / 1499132 / 1499131.',
    resumo: { liquidoFaturado: 3180.06, faturadoAnvisa: 242.02, dcpoaSif: 2938.04 },
    combos: [{ n: 1, pesoCombo: 30.8, pesoLiq: 531.4 }, { n: 2, pesoCombo: 28.4, pesoLiq: 929.2 }, { n: 3, pesoCombo: 21.4, pesoLiq: 281.4 }, { n: 4, pesoCombo: 32, pesoLiq: 444.4 }, { n: 8, pesoCombo: 26.5, pesoLiq: 1012.7 }],
  },
  part2: {
    dlg: { oe: '280926', placa: 'MIR6242', abertura: 12230, fechamento: 15760, nf: 3461.88, palletVazio: 144 },
    assets: { certificado: A(1), fotosDestino: A(2), docsAssinados: A(1), ticket: A(1) },
    legendaTicket: 'MTR Nº 2609138905 O CERTIFICADO\nDE DESTINAÇÃO FINAL Nº 3471869/2026\nÉ AJUSTADO A QUANTIDADE CONFORME O\nPESO LIQUIDO DA CARGA NA BALANÇA DO ATERRO.\nSOMANDO OS PESOS BRUTO DOS COMBOS.',
  },
};
const slides = buildSlides(book);
console.log(slides.map((s) => s.kind).join(' '));
const blob = await exportPptx(slides, resolveImage);
await mkdir('out', { recursive: true });
await writeFile('out/teste.pptx', Buffer.from(await blob.arrayBuffer()));
console.log('ok', slides.length, 'slides', blob.size, 'bytes');
