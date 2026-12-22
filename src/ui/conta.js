// Trocar senha (pelo menu, ou obrigatório no primeiro acesso / após senha provisória).
import { h, toast } from './dom.js';
import { field } from './widgets.js';
import { store } from '../store/index.js';

export function trocarSenha(root, { obrigatorio, pronto }) {
  const inp = (autocomplete) => h('input', { type: 'password', required: true, autocomplete, minlength: autocomplete === 'new-password' ? 8 : null });
  const atual = inp('current-password');
  const nova = inp('new-password');
  const repete = inp('new-password');
  const msg = h('p.err', { role: 'alert' });
  const btn = h('button.btn.primary', { type: 'submit' }, 'Salvar nova senha');
  root.replaceChildren(
    h('div.page-h', h('div', h('h1', 'Trocar senha'), obrigatorio ? h('p.muted', 'Troque a senha provisória para continuar.') : null)),
    h('form.blk.senha', {
      onsubmit: async (e) => {
        e.preventDefault();
        msg.textContent = '';
        if (nova.value !== repete.value) return (msg.textContent = 'As senhas novas não são iguais.');
        btn.disabled = true;
        try { await store.trocarSenha(atual.value, nova.value); toast('Senha alterada.'); pronto(); }
        catch (err) { msg.textContent = err.message; btn.disabled = false; }
      },
    }, field(obrigatorio ? 'Senha provisória' : 'Senha atual', atual), field('Nova senha (8 ou mais caracteres)', nova), field('Repita a nova senha', repete), msg, h('div.acts', btn)),
  );
}
