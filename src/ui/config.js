// Aba Configurações (só admin): limite de books guardados e o que já foi excluído.
import { h, toast } from './dom.js';
import { field } from './widgets.js';
import { store } from '../store/index.js';
import { quando } from './fluxo.js';

export async function config(root) {
  root.replaceChildren(h('p.muted', 'Carregando…'));
  const [limite, fora] = await Promise.all([store.getLimite(), store.excluidos().catch(() => [])]);
  const num = h('input', { type: 'number', min: 1, max: 500, required: true, value: limite });
  root.replaceChildren(h('div.page-h', h('h1', 'Configurações')),
    h('form.blk.uform.cfg', {
      onsubmit: async (e) => {
        e.preventDefault();
        try { await store.setLimite(Number(num.value)); toast('Limite salvo.'); }
        catch (err) { toast(err.message || String(err), true); }
      },
    },
    h('h2', 'Limite de books'),
    field('Máximo de books finalizados guardados', num),
    h('p.muted', 'Ao atingir o limite, só cria outro depois que um for excluído.'),
    h('button.btn.primary', { type: 'submit' }, 'Salvar')),
    h('section.blk', h('h2', 'Books excluídos'),
      fora.length ? h('table.tbl', h('thead', h('tr', ['Filial', 'OE', 'Carregamento', 'Pedido por', 'Aprovado por', 'Excluído em'].map((t) => h('th', t)))),
        h('tbody', fora.map((x) => h('tr', [x.filial, x.oe, x.data_carregamento, x.pedido_por, x.aprovado_por, quando(x.quando)].map((v) => h('td', v || '—'))))))
        : h('p.muted', 'Nenhum até agora.')));
}
