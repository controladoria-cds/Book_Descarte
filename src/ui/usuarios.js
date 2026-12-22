// Aba Usuários (só admin): criar, mudar perfil, senha provisória e remover.
import { h, toast } from './dom.js';
import { field } from './widgets.js';
import { PERFIS } from './perfis.js';
import { store } from '../store/index.js';

// sem caracteres que se confundem (0/O, 1/l/I)
const provisoria = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 55]).join('');
const opcoes = (atual) => Object.entries(PERFIS).map(([v, t]) => h('option', { value: v, selected: v === atual }, t));
const DESCR = 'Administrador faz tudo. Controladoria cria books e lança a parte 2, sem destravar a parte 1. Consultor só consulta e exporta.';

export async function usuarios(root, { eu }) {
  const lista = h('div', h('p.muted', 'Carregando…'));
  const aviso = h('div.blk.aviso', { hidden: true, role: 'status' });
  const mostrarSenha = (email, senha) => {
    aviso.hidden = false;
    aviso.replaceChildren(h('p', `Senha provisória de ${email}:`), h('code', senha),
      h('p.muted', 'Anote e entregue ao usuário: ela não aparece de novo. No primeiro acesso ele troca.'));
  };
  const agir = async (fn) => {
    try { await fn(); await carregar(); }
    catch (e) { toast(e.message || String(e), true); }
  };

  async function carregar() {
    let rows;
    try { rows = await store.usuarios('listar'); }
    catch (e) { return lista.replaceChildren(h('p.err', e.message)); }
    lista.replaceChildren(h('table.tbl.users',
      h('thead', h('tr', ['Nome', 'E-mail', 'Perfil', 'Ações'].map((t) => h('th', t)))),
      h('tbody', rows.map((u) => {
        const proprio = u.user_id === eu.id;
        return h('tr',
          h('td', h('strong', u.nome || '—'), u.trocar_senha ? h('span.muted', ' · senha provisória') : null),
          h('td', u.email),
          h('td', h('select', { disabled: proprio, 'aria-label': `Perfil de ${u.email}`, onchange: (e) => agir(async () => { await store.usuarios('perfil', { id: u.user_id, perfil: e.target.value }); toast('Perfil alterado.'); }) }, opcoes(u.perfil))),
          h('td', proprio ? h('span.muted', 'Você') : h('div.acts',
            h('button.link', { type: 'button', onclick: () => confirm(`Gerar senha provisória para ${u.email}? A senha atual deixa de valer.`) && agir(async () => { const senha = provisoria(); await store.usuarios('senha', { id: u.user_id, senha }); mostrarSenha(u.email, senha); }) }, 'Nova senha'),
            h('button.link.perigo', { type: 'button', onclick: () => confirm(`Remover o acesso de ${u.email}?`) && agir(async () => { await store.usuarios('remover', { id: u.user_id }); toast('Usuário removido.'); }) }, 'Remover'))));
      }))));
  }

  const nome = h('input', { type: 'text', required: true, autocomplete: 'off' });
  const email = h('input', { type: 'email', required: true, autocomplete: 'off' });
  const perfil = h('select', opcoes('controladoria'));
  const btn = h('button.btn.primary', { type: 'submit' }, 'Criar usuário');
  const form = h('form.blk', {
    onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true;
      const senha = provisoria();
      await agir(async () => {
        await store.usuarios('criar', { nome: nome.value.trim(), email: email.value.trim(), perfil: perfil.value, senha });
        mostrarSenha(email.value.trim(), senha);
        form.reset();
      });
      btn.disabled = false;
    },
  }, h('h2', 'Novo usuário'), h('div.grid', field('Nome', nome), field('E-mail', email), field('Perfil', perfil)), h('p.muted', DESCR), h('div.acts', btn));

  root.replaceChildren(h('div.page-h', h('h1', 'Usuários')), aviso, form, lista);
  await carregar();
}
