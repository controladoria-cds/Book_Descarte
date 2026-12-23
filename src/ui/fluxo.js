// Bloco da etapa no book: análise da Controladoria, devolução para a Logística e assinatura.
import { h, icon, toast } from './dom.js';
import { pode } from './perfis.js';
import { SECOES_P1 } from '../book/slides.js';

const ONDE = ['Dados do descarte', ...SECOES_P1.map((s) => `${s.n} ${s.t}`), 'Pedidos/NF', 'Combos', 'Outro'];
export const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const listaErros = (d) => h('ul.erros', d.itens.map((i) => h('li', h('strong', i.onde), ` — ${i.texto}`)));

// mover(status, registro) grava a mudança de etapa; exclusao: { pedir, recusar, aprovar, baixar }
export function blocoFluxo({ book, user, mover, exclusao }) {
  const analisa = pode(user, 'analisar');
  const bloco = (titulo, ...resto) => h('section.blk.fluxo', h('h2', titulo), ...resto);
  const registro = (tipo, extra) => ({ tipo, quando: new Date().toISOString(), quem: user.email, ...extra });

  if (book.status === 'retorno') {
    const d = book.devolucao || { itens: [] };
    return bloco('Retorno Logística', d.quem ? h('p.muted', `Devolvido por ${d.quem} em ${quando(d.quando)}. Corrigir:`) : null, listaErros(d),
      pode(user, 'criar') ? h('a.btn.primary.big', { href: `#/editar/${book.id}` }, 'Corrigir book') : h('p.muted', 'Aguardando a correção da Logística.'));
  }
  if (book.status === 'assinatura') {
    return bloco('Aguardando assinatura', h('p.muted', 'A parte 2 é liberada quando a assinatura voltar.'),
      analisa ? h('button.btn.primary.big', { type: 'button', onclick: () => confirm('A assinatura já voltou? A parte 2 será liberada.') && mover('aguardando', registro('assinado')) }, 'Assinatura recebida') : null);
  }
  if (book.status === 'assinatura2') {
    return bloco('Aguardando assinatura final', h('p.muted', 'Depois da assinatura o book fica completo e não muda mais.'),
      analisa ? h('button.btn.primary.big', { type: 'button', onclick: () => confirm('A assinatura final já voltou? O book será concluído.') && mover('completo', registro('finalizado')) }, 'Assinatura final recebida') : null);
  }
  if (book.status === 'completo') {
    const p = book.exclusao;
    if (p) {
      return bloco('Exclusão solicitada', h('p.muted', `Pedida por ${p.quem} em ${quando(p.quando)}. Confira se o PDF está na pasta do servidor.`),
        pode(user, 'excluir') ? h('div.acts', h('button.btn', { type: 'button', onclick: exclusao.recusar }, 'Recusar'), h('button.btn.primary', { type: 'button', onclick: exclusao.aprovar }, 'Aprovar e excluir'))
          : h('p.muted', 'Aguardando o administrador aprovar.'));
    }
    if (!analisa) return null;
    // o pedido só libera depois de baixar o PDF
    const pedir = h('button.btn', { type: 'button', disabled: true, onclick: () => confirm('O PDF já está salvo na pasta do servidor? O pedido vai para o administrador.') && exclusao.pedir() }, 'Pedir exclusão');
    const baixar = h('button.btn.primary', { type: 'button', onclick: async () => { if (await exclusao.baixar(baixar)) pedir.disabled = false; } }, icon('download'), 'Baixar PDF');
    return bloco('Arquivar e liberar espaço', h('p.muted', 'Baixe o PDF, salve na pasta do servidor e peça a exclusão. Ela apaga o book do site e não tem volta.'), h('div.acts', baixar, pedir));
  }
  if (book.status !== 'analise') return null;
  if (!analisa) return bloco('Aguardando Análise Controladoria', h('p.muted', 'O book está em revisão. Se houver erro, ele volta para correção.'));

  const linhas = h('div.marcas');
  const marcar = () => {
    const onde = h('select', { 'aria-label': 'Onde está o erro' }, ONDE.map((t) => h('option', t)));
    const texto = h('input', { type: 'text', 'aria-label': 'O que corrigir', placeholder: 'O que precisa corrigir' });
    const linha = h('div.marca', onde, texto, h('button.link.perigo', { type: 'button', onclick: () => { linha.remove(); pintar(); } }, 'Tirar'));
    linhas.append(linha);
    pintar();
    texto.focus();
  };
  const devolver = h('button.btn.big', { type: 'button', onclick: () => {
    const itens = [...linhas.children].map((l) => ({ onde: l.querySelector('select').value, texto: l.querySelector('input').value.trim() }));
    if (itens.some((i) => !i.texto)) return toast('Descreva cada erro marcado.', true);
    const d = registro('devolvido', { itens });
    mover('retorno', d, d);
  } }, 'Devolver para a Logística');
  const assinar = h('button.btn.primary.big', { type: 'button', onclick: () => confirm('Está tudo certo? O book segue para assinatura.') && mover('assinatura', registro('enviado')) }, 'Enviar para assinatura');
  // com erro marcado, só dá para devolver
  const pintar = () => { devolver.hidden = !linhas.children.length; assinar.hidden = !!linhas.children.length; };
  pintar();
  return bloco('Análise da Controladoria', h('p.muted', 'Confira os documentos. Se algo estiver errado, marque o erro.'), linhas,
    h('div.acts', h('button.btn', { type: 'button', onclick: marcar }, 'Marcar erro'), devolver, assinar));
}

const TIPOS = { devolvido: 'Devolvido para a Logística', corrigido: 'Corrigido e reenviado', enviado: 'Enviado para assinatura', assinado: 'Assinatura recebida', finalizado: 'Assinatura final recebida' };
export const blocoRevisoes = (book) => ((book.revisoes || []).length ? h('section.blk',
  h('h2', 'Andamento'),
  h('ol.hist', [...book.revisoes].reverse().map((r) => h('li',
    h('strong', TIPOS[r.tipo] || r.tipo), h('span.muted', ` · ${quando(r.quando)} · ${r.quem}`),
    r.itens ? listaErros(r) : null,
    r.mudancas?.length ? h('ul', r.mudancas.map((m) => h('li', m))) : null)))) : null);
