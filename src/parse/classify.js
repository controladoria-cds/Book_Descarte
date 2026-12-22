// Descobre qual documento é cada página, pelo texto (do PDF ou do OCR). Puro: testável no Node.
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ');

// ordem importa: o primeiro que casar vale. '' = não usar. `foto`: usar as fotos embutidas na página.
const COMUM = [
  [/^(?=.{0,400}$).*\bANEXO \d/, '', { corta: true }], // folha separadora (curta)
];
const PARTE1 = [
  ...COMUM,
  [/DLG ?0401001|PESQUISA DE SKU/, 'skuWms'],
  [/DLG ?0406005|HISTORICO (DE )?EXPEDI/, 'histExpedicao'],
  [/MANIFESTO DE TRANSPORTE (DE RESIDUOS|\W ?IMA\b)/, 'mtr'],
  [/DECLARACAO DE PRODUTOS DE ORIGEM ANIMAL|\bDCPOA\b/, 'dcpoa'],
  [/LAUDO DE DESCARTE/, 'laudo'],
  [/NAO (POSSUI )?RASTRE|SEM RASTRE/, 'cartasVeiculo'],
  // documentos de outra etapa: não seguem o destino da página anterior
  [/DANFE|NOTA FISCAL|CHAVE DE ACESSO|CERTIFICADO DE DESTINACAO|TICKET DE PESAGEM|LAUDO DE DESTRUICAO|\bCONCLUSAO\b|IMAGEM ?\d/, ''],
];
const PARTE2 = [
  ...COMUM,
  [/RELATORIO TECNICO DE COMPROVACAO/, 'docsAssinados'],
  [/\bCDF\W{0,4}CERTIFICADO|CERTIFICADO DE DESTINACAO FINAL\s*(CDF|N)|\bCDF N/, 'certificado'],
  [/GUIA DE PESAGEM|TICKET DE PESAGEM/, 'ticket'],
  [/IMAGEM ?\d+ ?\W{0,3} ?(VEICULO|LACRE|DESCARREG|RESIDUO|PROCESSAMENTO)/, 'fotosDestino', { foto: true }],
  [/MANIFESTO DE TRANSPORTE|DECLARACAO DE PRODUTOS DE ORIGEM ANIMAL|\bDCPOA\b|DANFE|NOTA FISCAL|CHAVE DE ACESSO|LAUDO DE DESTRUICAO|\bCONCLUSAO\b|ASSINATURA DO RECEBEDOR/, 'docsAssinados'],
  [/RASTREA(BILIDADE|MENTO)|HISTORICO DE POSICOES/, 'rastreabilidade'],
];
const NOME_ARQUIVO = [[/DCPOA/, 'dcpoa'], [/\bMTR\b/, 'mtr'], [/SKU|0401001/, 'skuWms'], [/0406005|EXPEDI/, 'histExpedicao'], [/LAUDO/, 'laudo'],
  [/\bCDF\b|CERTIFICADO/, 'certificado'], [/TICKET/, 'ticket'], [/RASTRE/, 'rastreabilidade'], [/ASSINAD|\bNF\b|DANFE/, 'docsAssinados']];

/** Regra que casa com o texto: {destino, foto?, corta?} ou null. */
export function regra(texto, parte) {
  const t = norm(texto);
  const r = (parte === 1 ? PARTE1 : PARTE2).find(([re]) => re.test(t));
  return r ? { destino: r[1], ...r[2] } : null;
}

/** paginas [{arquivo, texto}] -> [{destino, foto}]. Página sem pista segue a anterior do mesmo arquivo. */
export function classificar(paginas, parte, destinos) {
  let ant = null;
  return paginas.map((p) => {
    if (ant && ant.arquivo !== p.arquivo) ant = null;
    let r = regra(p.texto, parte);
    if (!r) {
      const nome = NOME_ARQUIVO.find(([re, d]) => destinos.includes(d) && re.test(norm(p.arquivo).replace(/[_.-]/g, ' ')));
      r = ant && !ant.corta ? { destino: ant.destino } : { destino: nome?.[1] || '' };
    }
    ant = { ...r, arquivo: p.arquivo };
    return { destino: destinos.includes(r.destino) ? r.destino : '', foto: !!r.foto };
  });
}
