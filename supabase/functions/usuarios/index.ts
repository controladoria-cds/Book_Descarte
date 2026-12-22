// Gestão de usuários: só administrador. Usa a service role, que nunca vai para o navegador.
// Publicar: Supabase > Edge Functions > Deploy a new function > Via Editor > nome "usuarios".
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const PERFIS = ['admin', 'controladoria', 'consultor'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: quem } = await sb.auth.getUser(token);
    if (!quem?.user) return json({ erro: 'Sessão expirada. Entre de novo.' }, 401);
    const { data: eu } = await sb.from('membros').select('perfil').eq('user_id', quem.user.id).maybeSingle();
    if (eu?.perfil !== 'admin') return json({ erro: 'Só o administrador gerencia usuários.' }, 403);

    const { acao, id, email, nome = '', perfil, senha } = await req.json();
    const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
    const senhaOk = () => { if (typeof senha !== 'string' || senha.length < 8) throw new Error('A senha precisa de 8 caracteres ou mais.'); };
    const perfilOk = () => { if (!PERFIS.includes(perfil)) throw new Error('Perfil inválido.'); };

    if (acao === 'listar') {
      const { data, error } = await sb.from('membros').select('user_id,email,nome,perfil,trocar_senha').order('email');
      falha(error);
      const auth = await sb.auth.admin.listUsers({ perPage: 1000 });
      falha(auth.error);
      const acesso = new Map(auth.data.users.map((u) => [u.id, u.last_sign_in_at]));
      return json(data!.map((m) => ({ ...m, ultimo_acesso: acesso.get(m.user_id) ?? null })));
    }
    if (acao === 'criar') {
      senhaOk(); perfilOk();
      const { data, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
      falha(error);
      const r = await sb.from('membros').insert({ user_id: data.user!.id, email: data.user!.email, nome, perfil, trocar_senha: true });
      if (r.error) await sb.auth.admin.deleteUser(data.user!.id); // não deixa login sem perfil
      falha(r.error);
      return json({ ok: true });
    }
    if (!id) return json({ erro: 'Usuário não informado.' }, 400);
    if (acao === 'nome') {
      if (!nome.trim()) return json({ erro: 'Informe o nome.' }, 400);
      falha((await sb.from('membros').update({ nome: nome.trim() }).eq('user_id', id)).error);
      return json({ ok: true });
    }
    if (id === quem.user.id) return json({ erro: 'Você não pode alterar o próprio acesso.' }, 400);
    if (acao === 'perfil') {
      perfilOk();
      falha((await sb.from('membros').update({ perfil, ...(nome.trim() && { nome: nome.trim() }) }).eq('user_id', id)).error);
    } else if (acao === 'senha') {
      senhaOk();
      falha((await sb.auth.admin.updateUserById(id, { password: senha })).error);
      falha((await sb.from('membros').update({ trocar_senha: true }).eq('user_id', id)).error);
    } else if (acao === 'remover') {
      falha((await sb.auth.admin.deleteUser(id)).error); // membros sai junto (on delete cascade)
    } else return json({ erro: 'Ação desconhecida.' }, 400);
    return json({ ok: true });
  } catch (e) {
    return json({ erro: (e as Error).message }, 400);
  }
});
