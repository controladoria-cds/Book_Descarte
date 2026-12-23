// Observação do checklist vem como texto corrido: junta linhas quebradas e separa os pares "chave: valor".
export function partesObs(texto) {
  const linhas = [];
  for (const l of String(texto || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    if (linhas.length && /^\p{Ll}/u.test(l) && !/[.;:!?]$/.test(linhas.at(-1))) linhas.push(`${linhas.pop()} ${l}`);
    else linhas.push(l);
  }
  const out = [];
  for (const l of linhas) {
    const par = l.match(/^(.+?)\s*=\s*(.+?)\.?$/) || l.match(/^(OE|Carga)\s*:?\s+(\d\S*?)\.?$/i);
    if (!par) out.push({ texto: l });
    else {
      const valor = par[2][0].toUpperCase() + par[2].slice(1);
      if (out.at(-1)?.pares) out.at(-1).pares.push([par[1], valor]);
      else out.push({ pares: [[par[1], valor]] });
    }
  }
  return out;
}
