// DLG de pesagem (xlsx/csv, padrão da aba "Base") e tabelas coladas do Excel.
import * as XLSX from 'xlsx';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

/** "3.349,80" | "3349.8" | 3349.8 -> número */
export function num(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^\d,.\-]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 3.349 colado sem decimais = 3349
  return Number.isFinite(+s) ? +s : 0;
}

const COLS = {
  placa: ['PLACA'],
  abertura: ['PESO DE ABERTURA', 'PESO ABERTURA'],
  fechamento: ['PESO DE FECHAMENTO', 'PESO FECHAMENTO'],
  nf: ['PESO NF', 'PESO BRUTO NF'],
  palletVazio: ['PESO PALLET VAZIO', 'PESO DE PALLETS'],
  carga: ['CARGA'],
  oe: ['OE'],
  situacao: ['SITUACAO'],
  dataAbertura: ['DATA/HORA ABERTURA DE PESO'],
  dataFechamento: ['DATA/HORA FECHAMENTO DE PESO'],
};

/** Lê o DLG0501107W (qualquer aba com cabeçalho PLACA + PESO DE ABERTURA). Devolve linhas. */
export async function parseDlg(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
    const hi = rows.findIndex((r) => r.map(norm).includes('PLACA') && r.some((c) => norm(c).includes('ABERTURA')));
    if (hi < 0) continue;
    const head = rows[hi].map(norm);
    const idx = Object.fromEntries(
      Object.entries(COLS).map(([k, alts]) => [k, head.findIndex((h) => alts.includes(h))]),
    );
    const out = rows.slice(hi + 1).filter((r) => r[idx.placa]).map((r) => {
      const o = {};
      for (const k of Object.keys(COLS)) {
        const v = idx[k] >= 0 ? r[idx[k]] : '';
        o[k] = ['placa', 'carga', 'oe', 'situacao', 'dataAbertura', 'dataFechamento'].includes(k) ? String(v).trim() : num(v);
      }
      return o;
    });
    if (out.length) return out;
  }
  throw new Error('Não achei a tabela do DLG (colunas PLACA e PESO DE ABERTURA).');
}

/** Texto colado do Excel (TSV) -> matriz de células. */
export function parseTsv(text) {
  return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t').map((c) => c.trim()));
}

const semCab = (rows, re) => (rows.length && re.test(norm(rows[0].join(' '))) ? rows.slice(1) : rows);

/** Colunas: PEDIDO, NOTA FISCAL, MOTIVO, PESO, VALOR (ignora cabeçalho e linha Total). */
export function parsePedidos(text) {
  return semCab(parseTsv(text), /PEDIDO|NOTA/)
    .filter((r) => r.length >= 4 && !/^TOTAL/.test(norm(r[0])))
    .map((r) => ({ pedido: r[0], nf: r[1], motivo: r[2], peso: num(r[3]), valor: num(r[4]) }));
}

/** Colunas: COMBO, PESO COMBO (PLT+PAPELÃO), PESO LIQ. */
export function parseCombos(text) {
  return semCab(parseTsv(text), /COMBO/)
    .filter((r) => r.length >= 3 && !/^TOTAL/.test(norm(r[0])))
    .map((r) => ({ n: r[0], pesoCombo: num(r[1]), pesoLiq: num(r[2]) }));
}

export const fmt = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
