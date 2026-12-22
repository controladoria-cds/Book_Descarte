import './style.css';
import { h } from './ui/dom.js';
import { store } from './store/index.js';
import { acompanhamento } from './ui/acompanhamento.js';
import { criacao } from './ui/criacao.js';
import { livro } from './ui/livro.js';

const app = document.getElementById('app');
const go = (hash) => { location.hash = hash; };
const ROTAS = [['#/acompanhamento', 'Acompanhamento'], ['#/criacao', 'Criação']];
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
  ));
}

async function render() {
  const [, rota = 'acompanhamento', id] = location.hash.split('/');
  const base = `#/${rota}`;
  const user = await store.getUser();
  const view = h('main.view', { id: 'main' });
  app.replaceChildren(
    h('a.skip', { href: '#main' }, 'Ir para o conteúdo'),
    h('header.top',
      h('a.brand', { href: '#/acompanhamento' }, marca()),
      h('nav', ROTAS.map(([hash, t]) => h('a', { href: hash, 'aria-current': base === hash || (['livro', 'editar'].includes(rota) && hash === ROTAS[0][0]) ? 'page' : null }, t))),
      h('div.who', store.mode === 'local' ? h('span.muted', 'Modo local: books só neste navegador') : [h('span.muted', user?.email), h('button.link', { type: 'button', onclick: async () => { await store.signOut(); render(); } }, 'Sair')]),
    ),
    view,
  );
  try {
    if (rota === 'criacao') await criacao(view, { go });
    else if (rota === 'livro' && id) {
      sessionStorage.removeItem(`destravar:${id}`); // voltar/cancelar exige novo motivo
      await livro(view, { go, id });
    }
    else if (rota === 'editar' && id) {
      const motivo = sessionStorage.getItem(`destravar:${id}`); // só entra pelo botão "Destravar"
      if (motivo) await criacao(view, { go, id, motivo });
      else go(`#/livro/${id}`);
    }
    else await acompanhamento(view, { go });
  } catch (e) {
    console.error(e);
    view.replaceChildren(h('p.err', `Erro: ${e.message || e}`));
  }
}

async function start() {
  if (!(await store.getUser())) return login();
  render();
}
window.addEventListener('hashchange', () => store.getUser().then((u) => u && render()));
start();
