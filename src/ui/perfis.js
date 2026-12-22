// Perfis de acesso. A barreira real é o RLS (supabase/schema.sql); aqui só se esconde o que não pode.
export const PERFIS = { admin: 'Administrador', controladoria: 'Controladoria', consultor: 'Consultor' };
export const podeEditar = (u) => u?.perfil === 'admin' || u?.perfil === 'controladoria'; // cria book e lança parte 2
export const ehAdmin = (u) => u?.perfil === 'admin'; // destrava parte 1 e gerencia usuários
