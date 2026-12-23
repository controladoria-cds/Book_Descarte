// Aba Acompanhamento: banco de books com filtro e progresso da parte 2.
import { h, icon, toast } from './dom.js';
import { store } from '../store/index.js';
import { pode, podeEditar } from './perfis.js';
import { progressoP2, STATUS_TXT } from '../book/model.js';

const FILTROS = [['todos', 'Todos'], ['aguardando', 'Aguardando'], ['completo', 'Completos']];
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function acompanhamento(root, { go, user }) {
  const cria = podeEditar(user);
  root.replaceChildren(h('p.muted', 'Carregando…'));
  const admin = pode(user, 'excluir');
  const noFiltro = (b, v) => v === 'todos' || (v === 'completo') === (b.status === 'completo');
  const livros = (await store.listBooks()).map((l) => l.data || l).filter((b) => b.part1);
  let filtro = 'todos';
  let busca = '';

  const tabela = h('div');
  const barra = h('div.bar',
    h('div.seg', FILTROS.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === filtro), onclick: (e) => {
      filtro = v;
      barra.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', b === e.currentTarget));
      draw();
    } }, `${t} `, h('span.count', String(livros.filter((b) => noFiltro(b, v)).length))))),
    h('input.search', { type: 'search', placeholder: 'Buscar por OE, filial, conferente…', 'aria-label': 'Buscar', oninput: (e) => { busca = norm(e.target.value); draw(); } }),
  );

  // completo nunca é excluído
  async function excluir(b) {
    if (!confirm(`Excluir o book OE ${b.part1.oe || 'sem número'} (${b.part1.cd} · ${b.part1.filial})? Fotos, documentos e histórico são apagados e não voltam.`)) return;
    try {
      await store.deleteBook(b.id);
      toast('Book excluído.');
      await acompanhamento(root, { go, user });
    } catch (e) { toast(e.message || String(e), true); }
  }

  function draw() {
    const rows = livros
      .filter((b) => noFiltro(b, filtro))
      .filter((b) => !busca || norm(`${b.part1.oe} ${b.part1.cd} ${b.part1.filial} ${b.part1.conferente} ${b.part1.data}`).includes(busca))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    if (!rows.length) {
      tabela.replaceChildren(h('div.empty',
        h('p', livros.length ? 'Nenhum book com esse filtro.' : 'Nenhum book ainda.'),
        livros.length || !cria ? null : h('button.btn.primary', { type: 'button', onclick: () => go('#/criacao') }, icon('plus'), 'Criar o primeiro book')));
      return;
    }
    tabela.replaceChildren(h('table.tbl',
      h('thead', h('tr', ['CD / Filial', 'OE', 'Data', 'Situação', 'Parte 2', 'Atualizado', ...(admin ? [h('span.sr', 'Ações')] : [])].map((t) => h('th', t)))),
      h('tbody', rows.map((b) => {
        const p = progressoP2(b);
        return h('tr.click', { tabindex: 0, onclick: () => go(`#/livro/${b.id}`), onkeydown: (e) => e.key === 'Enter' && e.target === e.currentTarget && go(`#/livro/${b.id}`) },
          h('td', h('strong', `${b.part1.cd} · ${b.part1.filial}`)),
          h('td.num', b.part1.oe),
          h('td.num', b.part1.data),
          h('td', b.status === 'completo' ? h('span.ok', icon('check', 15), STATUS_TXT.completo) : h(b.status.startsWith('retorno') ? 'strong.err' : 'span', STATUS_TXT[b.status] || b.status), b.exclusao ? h('div.err', 'Exclusão solicitada') : null),
          h('td', h('div.prog', h('progress', { max: p.total, value: p.feitos }), h('span.num', `${p.feitos}/${p.total}`))),
          h('td.num.muted', b.updatedAt ? new Date(b.updatedAt).toLocaleDateString('pt-BR') : ''),
          admin ? h('td', b.status === 'completo' ? null : h('button.link.perigo', { type: 'button', 'aria-label': `Excluir book OE ${b.part1.oe}`, onclick: (e) => { e.stopPropagation(); excluir(b); } }, 'Excluir')) : null);
      }))));
  }

  root.replaceChildren(h('div.page-h', h('h1', 'Book de Descarte CDs'), cria ? h('button.btn.primary', { type: 'button', onclick: () => go('#/criacao') }, icon('plus'), 'Novo book') : null), h('section.card', barra, tabela));
  draw();
}
