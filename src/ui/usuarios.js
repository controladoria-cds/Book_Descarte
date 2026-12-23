// Aba Usuários (só admin): lista com busca e filtro; o painel ao lado cria ou edita.
import { h, toast } from './dom.js';
import { field } from './widgets.js';
import { PERMISSOES, PADRAO, ehDono } from './perfis.js';
import { store } from '../store/index.js';

// sem caracteres que se confundem (0/O, 1/l/I)
const provisoria = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 55]).join('');
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const iniciais = (s) => s.split(/[\s.@_-]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
function acesso(iso) {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `hoje ${hora}` : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`;
}

export async function usuarios(root, { eu }) {
  let rows = [];
  let busca = '';
  let filtro = 'todos';
  let editando = null;
  let perfis = PADRAO;
  let perfilEdit = null; // perfil aberto no painel: {} = novo
  const nomes = () => Object.fromEntries(perfis.map((p) => [p.id, p.nome]));
  const opcoes = (atual) => perfis.map((p) => h('option', { value: p.id, selected: p.id === atual }, p.nome));

  const aviso = h('div.blk.aviso', { hidden: true, role: 'status' });
  const lista = h('div', h('p.muted.ufiltro', 'Carregando…'));
  const total = h('span.count');
  const filtros = h('div.ufiltro');
  const painel = h('div');

  const mostrarSenha = (email, senha) => {
    aviso.hidden = false;
    aviso.replaceChildren(h('p', `Senha provisória de ${email}:`), h('code', senha),
      h('p.muted', 'Anote e entregue ao usuário: ela não aparece de novo. No primeiro acesso ele troca.'));
  };
  const agir = async (fn) => {
    try { await fn(); await carregar(); return true; }
    catch (e) { toast(e.message || String(e), true); return false; }
  };

  const editar = (u) => { perfilEdit = null; editando = u; desenharPainel(); desenharLista(); painel.querySelector('input').focus(); };
  const excluir = (u) => confirm(`Excluir o usuário ${u.email}? Ele perde o acesso ao site.`) && agir(async () => {
    await store.usuarios('remover', { id: u.user_id });
    if (editando?.user_id === u.user_id) { editando = null; desenharPainel(); }
    toast('Usuário excluído.');
  });

  function desenharLista() {
    const vis = rows
      .filter((u) => filtro === 'todos' || u.perfil === filtro)
      .filter((u) => !busca || norm(`${u.nome} ${u.email}`).includes(busca));
    if (!vis.length) return lista.replaceChildren(h('p.muted.ufiltro', 'Ninguém com esse filtro.'));
    lista.replaceChildren(h('table.tbl.users',
      h('thead', h('tr', ['Pessoa', 'Perfil', 'Último acesso', ''].map((t) => h('th', t || h('span.sr', 'Ações'))))),
      h('tbody', vis.map((u) => h('tr', { class: editando?.user_id === u.user_id ? 'sel' : null },
        h('td', h('div.pessoa', h('span.avatar', { 'aria-hidden': 'true' }, iniciais(u.nome || u.email)),
          h('span', h('strong', u.nome || 'Sem nome'), h('span.muted', u.email)))),
        h('td', nomes()[u.perfil] || u.perfil, u.trocar_senha ? h('div.muted', 'senha provisória') : null),
        h('td.muted', acesso(u.ultimo_acesso)),
        h('td', h('div.acoes', u.user_id === eu.id ? h('span.muted', 'Você') : null,
          h('button.link', { type: 'button', 'aria-label': `Editar ${u.email}`, onclick: () => editar(u) }, 'Editar'),
          u.user_id === eu.id ? null : h('button.link.perigo', { type: 'button', 'aria-label': `Excluir ${u.email}`, onclick: () => excluir(u) }, 'Excluir'))))))));
  }

  function desenharFiltros() {
    total.textContent = rows.length;
    filtros.replaceChildren(h('div.seg', [['todos', 'Todos'], ...Object.entries(nomes())].map(([v, t]) =>
      h('button', { type: 'button', 'aria-pressed': String(v === filtro), onclick: () => { filtro = v; desenharFiltros(); desenharLista(); } },
        t, h('span.count', String(v === 'todos' ? rows.length : rows.filter((u) => u.perfil === v).length))))));
  }

  const fechar = () => { editando = null; desenharPainel(); desenharLista(); };

  // criar e alterar perfis: só o responsável do sistema
  function painelPerfil() {
    const p = perfilEdit;
    const nome = h('input', { type: 'text', required: true, maxlength: 40, autocomplete: 'off', value: p.nome || '' });
    const marcas = Object.entries(PERMISSOES).map(([v, t]) => h('label.marcar', h('input', { type: 'checkbox', value: v, checked: p.pode?.includes(v) }), t));
    const btn = h('button.btn.primary.big', { type: 'submit' }, p.id ? 'Salvar perfil' : 'Criar perfil');
    const proprios = perfis.filter((x) => !x.sistema);
    painel.replaceChildren(h('form.blk.uform', {
      onsubmit: async (e) => {
        e.preventDefault();
        btn.disabled = true;
        const ok = await agir(async () => {
          await store.usuarios('perfil_salvar', { id: p.id, nome: nome.value.trim(), pode: marcas.map((m) => m.firstChild).filter((c) => c.checked).map((c) => c.value) });
          toast('Perfil salvo.');
        });
        if (ok) { perfilEdit = {}; desenharPainel(); } else btn.disabled = false;
      },
    },
    h('h2', p.id ? 'Editar perfil' : 'Novo perfil'),
    field('Nome do perfil', nome),
    h('fieldset', h('legend', 'O que pode fazer'), h('p.muted', 'Todo perfil consulta e exporta.'), marcas),
    btn,
    proprios.length ? h('ul.perfis-l', proprios.map((x) => h('li', h('span', x.nome),
      h('button.link', { type: 'button', 'aria-label': `Editar perfil ${x.nome}`, onclick: () => { perfilEdit = x; desenharPainel(); } }, 'Editar'),
      h('button.link.perigo', { type: 'button', 'aria-label': `Excluir perfil ${x.nome}`, onclick: () => confirm(`Excluir o perfil ${x.nome}?`) && agir(async () => { await store.usuarios('perfil_excluir', { id: x.id }); perfilEdit = {}; desenharPainel(); toast('Perfil excluído.'); }) }, 'Excluir')))) : null,
    h('div.uacts', h('button.link', { type: 'button', onclick: () => { perfilEdit = null; desenharPainel(); } }, 'Fechar'))));
  }

  function desenharPainel() {
    if (perfilEdit) return painelPerfil();
    const u = editando;
    const proprio = u?.user_id === eu.id; // no próprio cadastro só o nome muda
    const nome = h('input', { type: 'text', required: true, autocomplete: 'off', value: u?.nome || '' });
    const email = h('input', { type: 'email', required: true, autocomplete: 'off', spellcheck: false });
    const perfil = h('select', opcoes(u?.perfil || 'controladoria'));
    const senha = h('input', { type: 'text', required: true, minlength: 8, autocomplete: 'off', spellcheck: false, value: provisoria() });
    const btn = h('button.btn.primary.big', { type: 'submit' }, u ? 'Salvar alterações' : 'Criar usuário');
    const form = h('form.blk.uform', {
      onsubmit: async (e) => {
        e.preventDefault();
        btn.disabled = true;
        const ok = await agir(async () => {
          if (u) {
            await store.usuarios(proprio ? 'nome' : 'perfil', { id: u.user_id, nome: nome.value.trim(), perfil: perfil.value });
            editando = null;
            toast('Usuário atualizado.');
          } else {
            await store.usuarios('criar', { nome: nome.value.trim(), email: email.value.trim(), perfil: perfil.value, senha: senha.value });
            mostrarSenha(email.value.trim(), senha.value);
          }
        });
        if (ok) { desenharPainel(); desenharLista(); } else btn.disabled = false;
      },
    },
    h('h2', u ? 'Editar usuário' : 'Novo usuário'),
    u ? h('p.muted', u.email) : null,
    field('Nome', nome),
    u ? null : field('E-mail', email),
    proprio ? null : field('Perfil', perfil),
    u ? null : h('label.fld', h('span', 'Senha inicial'), h('div.senha-l', senha, h('button.btn', { type: 'button', onclick: () => { senha.value = provisoria(); } }, 'Gerar'))),
    btn,
    proprio ? h('div.uacts', h('button.link', { type: 'button', onclick: fechar }, 'Cancelar')) : u ? h('div.uacts',
      h('button.link', { type: 'button', onclick: () => confirm(`Gerar senha provisória para ${u.email}? A senha atual deixa de valer.`) && agir(async () => { const nova = provisoria(); await store.usuarios('senha', { id: u.user_id, senha: nova }); mostrarSenha(u.email, nova); }) }, 'Gerar nova senha'),
      h('button.link.perigo', { type: 'button', onclick: () => excluir(u) }, 'Excluir usuário'),
      h('button.link', { type: 'button', onclick: fechar }, 'Cancelar')) : null);
    painel.replaceChildren(form);
  }

  async function carregar() {
    try { [rows, perfis] = [await store.usuarios('listar'), await store.perfis()]; }
    catch (e) { return lista.replaceChildren(h('p.err.ufiltro', e.message)); }
    desenharFiltros();
    desenharLista();
  }

  desenharPainel();
  root.replaceChildren(h('div.page-h', h('h1', 'Usuários'), ehDono(eu) ? h('button.btn.primary', { type: 'button', onclick: () => { editando = null; perfilEdit = {}; desenharPainel(); desenharLista(); painel.querySelector('input').focus(); } }, 'Criar perfil') : null), aviso,
    h('div.ugrid',
      h('section.card',
        h('div.bar', h('h2', 'Equipe', total), h('input.search', { type: 'search', placeholder: 'Buscar nome ou e-mail…', 'aria-label': 'Buscar usuário', oninput: (e) => { busca = norm(e.target.value); desenharLista(); } })),
        filtros, lista),
      painel));
  await carregar();
}
