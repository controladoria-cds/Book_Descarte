import './style.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import { h, icon } from './ui/dom.js';
import { store } from './store/index.js';
import { acompanhamento } from './ui/acompanhamento.js';
import { criacao } from './ui/criacao.js';
import { livro } from './ui/livro.js';
import { usuarios } from './ui/usuarios.js';
import { trocarSenha } from './ui/conta.js';
import { PERFIS, ehAdmin, podeEditar } from './ui/perfis.js';

const app = document.getElementById('app');
const go = (hash) => { location.hash = hash; };
const MENU = [['acompanhamento', 'Acompanhamento', 'books'], ['criacao', 'Criação', 'novo', podeEditar], ['usuarios', 'Usuários', 'users', ehAdmin]];
const NOME = 'Book de Descarte CDs';
const logo = (arq, alt) => h(`img.logo.${arq.split('.')[0]}`, { src: `${import.meta.env.BASE_URL}assets/${arq}`, alt });
const marca = () => [logo('seara.svg', 'Seara'), logo('jbs.png', 'JBS'), h('span', NOME)];

function login() {
  const msg = h('p.err', { role: 'alert' });
  const email = h('input', { type: 'email', required: true, autocomplete: 'username' });
  const senha = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  app.replaceChildren(h('main.login',
    h('h1.brand', marca()),
    h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        msg.textContent = '';
        try { await store.signIn(email.value, senha.value); start(); } catch (err) { msg.textContent = err.message; }
      },
    }, h('label.fld', h('span', 'E-mail'), email), h('label.fld', h('span', 'Senha'), senha), msg, h('button.btn.primary.big', { type: 'submit' }, 'Entrar')),
    h('p.muted', 'Esqueceu a senha? Peça ao administrador uma senha provisória.'),
  ));
}

// item do menu: ícone + rótulo (o rótulo some com o menu fechado, o title continua)
const item = (tag, ic, rotulo, props) => h(tag, { title: rotulo, ...props }, icon(ic, 20), h('span.lbl', rotulo));

function casca(user, rota, atual, view) {
  const shell = h('div.shell');
  const botao = item('button.toggle', 'menu', 'Menu', { type: 'button', onclick: () => abrir(!shell.classList.contains('aberto'), true) });
  const abrir = (aberto, guardar) => {
    shell.classList.toggle('aberto', aberto);
    botao.setAttribute('aria-expanded', aberto);
    botao.title = aberto ? 'Fechar menu' : 'Abrir menu';
    botao.querySelector('.lbl').textContent = botao.title;
    if (guardar) localStorage.setItem('menu', aberto ? 'aberto' : 'fechado');
  };
  const nome = user.nome || user.email;
  const local = store.mode === 'local';
  shell.append(
    h('a.skip', { href: '#main' }, 'Ir para o conteúdo'),
    h('aside.side',
      h('a.brand', { href: '#/acompanhamento', 'aria-label': NOME }, marca()),
      h('nav', { 'aria-label': 'Menu' }, botao,
        MENU.filter(([, , , pode]) => !pode || pode(user)).map(([r, t, ic]) => item('a', ic, t, { href: `#/${r}`, 'aria-current': atual === r ? 'page' : null }))),
      h('div.who',
        h('div.me', { title: local ? 'Modo local: books só neste navegador' : `${nome} · ${PERFIS[user.perfil]}` },
          h('span.avatar', { 'aria-hidden': 'true' }, local ? 'L' : nome.trim()[0].toUpperCase()),
          h('span.lbl', h('strong', local ? 'Modo local' : nome), h('span.muted', local ? 'só neste navegador' : PERFIS[user.perfil]))),
        local ? null : [item('a', 'key', 'Trocar senha', { href: '#/senha', 'aria-current': rota === 'senha' ? 'page' : null }),
          item('button', 'power', 'Sair', { type: 'button', onclick: sair })],
      ),
    ),
    view,
  );
  abrir(localStorage.getItem('menu') === 'aberto');
  app.replaceChildren(shell);
}

const sair = async () => { await store.signOut(); location.hash = ''; start(); };

async function render() {
  let [, rota = 'acompanhamento', id] = location.hash.split('/');
  const user = await store.getUser();
  if (!user) return login();
  if (!user.perfil) {
    return app.replaceChildren(h('main.login', h('h1.brand', marca()), h('p', `${user.email} não tem acesso. Peça ao administrador.`), h('button.btn', { type: 'button', onclick: sair }, 'Sair')));
  }
  if (user.trocarSenha) rota = 'senha';
  const atual = ['livro', 'editar'].includes(rota) ? 'acompanhamento' : rota;
  const local = store.mode === 'local';
  const view = h('main.view', { id: 'main' });
  casca(user, rota, atual, view);
  try {
    if (rota === 'senha' && !local) trocarSenha(view, { obrigatorio: user.trocarSenha, pronto: () => { if (location.hash === '#/acompanhamento') render(); else go('#/acompanhamento'); } });
    else if (rota === 'usuarios' && ehAdmin(user)) await usuarios(view, { eu: user });
    else if (rota === 'criacao' && podeEditar(user)) await criacao(view, { go });
    else if (rota === 'livro' && id) {
      sessionStorage.removeItem(`destravar:${id}`); // voltar/cancelar exige novo motivo
      await livro(view, { go, id, user });
    }
    else if (rota === 'editar' && id) {
      const motivo = sessionStorage.getItem(`destravar:${id}`); // só entra pelo botão "Destravar"
      if (motivo && ehAdmin(user)) await criacao(view, { go, id, motivo });
      else go(`#/livro/${id}`);
    }
    else await acompanhamento(view, { go, user });
  } catch (e) {
    console.error(e);
    view.replaceChildren(h('p.err', `Erro: ${e.message || e}`));
  }
}

async function start() {
  try { await render(); }
  catch (e) { console.error(e); app.replaceChildren(h('main.login', h('p.err', `Erro: ${e.message || e}`), h('button.btn', { type: 'button', onclick: sair }, 'Sair'))); }
}
window.addEventListener('hashchange', () => store.getUser().then((u) => u && start()));
start();
