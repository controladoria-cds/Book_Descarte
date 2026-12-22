// O que mudou na parte 1 entre destravar e salvar (texto para o histórico).
import { grupos, SECOES_P1 } from './slides.js';

const CAMPOS = [['cd', 'CD'], ['filial', 'Filial'], ['data', 'Data do carregamento'], ['conferente', 'Conferente'], ['oe', 'OE'], ['sif', 'SIF'], ['nncs', 'NNCs'], ['obs', 'Observação'], ['dcpoaTexto', 'Texto da DCPOA']];
const RESUMO = [['liquidoFaturado', 'Peso líquido faturado'], ['faturadoAnvisa', 'Faturado ANVISA'], ['dcpoaSif', 'DCPOA (SIF)']];
const txt = (v) => (typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : (Array.isArray(v) ? v.join(', ') : String(v ?? '')) || '—');
const n2 = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const soma = (l, k) => n2((l || []).reduce((t, r) => t + (+r[k] || 0), 0));

export function diffParte1(a, b) {
  const out = [];
  const muda = (t, de, para) => { if (de !== para) out.push(`${t}: ${de} → ${para}`); };
  for (const [k, t] of CAMPOS) muda(t, txt(a[k]), txt(b[k]));
  for (const [k, t, peso] of [['pedidos', 'Pedidos/NF', 'peso'], ['combos', 'Combos', 'pesoCombo']]) {
    if (JSON.stringify(a[k] || []) === JSON.stringify(b[k] || [])) continue;
    out.push(`${t}: ${(a[k] || []).length} (${soma(a[k], peso)} kg) → ${(b[k] || []).length} (${soma(b[k], peso)} kg)`);
  }
  for (const [k, t] of RESUMO) muda(t, n2(a.resumo?.[k]), n2(b.resumo?.[k]));
  for (const k of new Set([...Object.keys(a.assets || {}), ...Object.keys(b.assets || {})])) {
    const [x, y] = [a, b].map((p) => grupos(p.assets?.[k]).map((g) => g.map((r) => r.id)));
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    const s = SECOES_P1.find((s) => s.key === k);
    const nome = s ? `${s.n} ${s.t}` : k === 'cartasVeiculo' ? '14 Carta de veículo não rastreado' : k;
    const [ix, iy] = [x.flat(), y.flat()];
    const tirados = ix.filter((i) => !iy.includes(i)).length;
    const novos = iy.filter((i) => !ix.includes(i)).length;
    out.push(`${nome}: ${[tirados && `${tirados} retirado(s)`, novos && `${novos} incluído(s)`].filter(Boolean).join(', ') || 'ordem ou slides alterados'}`);
  }
  return out;
}
