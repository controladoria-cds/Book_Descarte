// Roda fn em vários itens ao mesmo tempo (envio de fotos); devolve na ordem da lista.
// Se um falhar, não começa outros, espera os que já saíram e só então lança o erro.
export async function emParalelo(lista, fn, aoAvancar = () => {}, n = 6) {
  const out = new Array(lista.length);
  let prox = 0, feitos = 0, erro = null;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => {
    while (prox < lista.length && !erro) {
      const i = prox++;
      try { out[i] = await fn(lista[i], i); aoAvancar(++feitos, lista.length); }
      catch (e) { erro ||= e; }
    }
  }));
  if (erro) throw erro;
  return out;
}
