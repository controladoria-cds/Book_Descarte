// Perfis de acesso. A barreira real é o RLS (supabase/schema.sql); aqui só se esconde o que não pode.
export const DONO = 'gabriel.santo@seara.com.br'; // único que cria perfis (a Edge Function confere de novo)
export const PERMISSOES = {
  criar: 'Criar book, corrigir o que voltar e lançar a parte 2',
  analisar: 'Analisar, devolver e enviar para assinatura',
  destravar: 'Destravar a parte 1',
  excluir: 'Excluir books não finalizados',
};
// espelho da tabela perfis: vale no modo local e enquanto o schema.sql novo não foi rodado
export const PADRAO = [
  { id: 'admin', nome: 'Administrador', pode: ['criar', 'analisar', 'destravar', 'excluir'], sistema: true },
  { id: 'controladoria', nome: 'Controladoria', pode: ['criar', 'analisar'], sistema: true },
  { id: 'logistica', nome: 'Logística', pode: ['criar'], sistema: true },
  { id: 'consultor', nome: 'Consultor', pode: [], sistema: true },
];
export const comPerfil = (u, lista = PADRAO) => {
  const p = lista.find((x) => x.id === u.perfil);
  return { ...u, pode: p?.pode || [], perfilNome: p?.nome || u.perfil };
};
export const pode = (u, acao) => !!u?.pode?.includes(acao);
export const podeEditar = (u) => pode(u, 'criar');
export const ehAdmin = (u) => u?.perfil === 'admin'; // gerencia usuários
export const ehDono = (u) => u?.email?.toLowerCase() === DONO;
