// Memória de cálculo (slide 11). Fórmulas da planilha "Memória de cálculo - (BALANÇA)":
//   carregado = fechamento - abertura
//   divergência = carregado - peso NF - peso pallet vazio
//   divergência real = carregado - (pallets/combos) - líquido dos pedidos
// dlg: linha da aba Base: {placa, carga, oe, abertura, fechamento, nf, palletVazio}
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const r2 = (v) => Math.round(v * 100) / 100;

export function calcMemorial(dlg, pedidos = [], combos = []) {
  if (!dlg || !dlg.abertura || !dlg.fechamento) return null;
  const carregado = r2(num(dlg.fechamento) - num(dlg.abertura));
  const linhas = (combos || []).map((c) => {
    const pesoCombo = num(c.pesoCombo);
    const liq = num(c.pesoLiq);
    return { combo: c.n, pesoCombo, liq, brt: r2(liq + pesoCombo) };
  });
  const totalCombo = r2(linhas.reduce((t, l) => t + l.pesoCombo, 0));
  const totalLiq = r2(linhas.reduce((t, l) => t + l.liq, 0));
  const totalBrt = r2(linhas.reduce((t, l) => t + l.brt, 0));
  const liqPedidos = r2((pedidos || []).reduce((t, p) => t + num(p.peso), 0));
  return {
    carga: dlg.oe || dlg.carga || '',
    placa: dlg.placa || '',
    top: {
      abertura: num(dlg.abertura),
      fechamento: num(dlg.fechamento),
      carregado,
      pallets: num(dlg.palletVazio),
      nf: num(dlg.nf),
      div: r2(carregado - num(dlg.nf) - num(dlg.palletVazio)),
    },
    real: {
      abertura: num(dlg.abertura),
      fechamento: num(dlg.fechamento),
      carregado,
      palletCombo: totalCombo,
      liqPedidos,
      div: r2(carregado - totalCombo - liqPedidos),
    },
    combos: { rows: linhas, total: { pesoCombo: totalCombo, liq: totalLiq, brt: totalBrt } },
  };
}
