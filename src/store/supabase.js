// Backend Supabase: auth e-mail/senha, tabela books, bucket privado book-assets.
import { createClient } from '@supabase/supabase-js';
import { comPerfil, PADRAO } from '../ui/perfis.js';
import { LIMITE_PADRAO } from '../book/model.js';

const sb = createClient(new URL(import.meta.env.VITE_SUPABASE_URL).origin, /* aceita secret colado com /rest/v1/ */ import.meta.env.VITE_SUPABASE_ANON_KEY);
const bucket = () => sb.storage.from('book-assets');
const urls = new Map(); // `${bookId}/${assetId}` -> objectURL

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
let cache = null; // perfil do usuário logado
// sem a tabela (schema.sql novo não rodado) valem os perfis padrão
async function perfis() {
  const { data, error } = await sb.from('perfis').select('id,nome,pode,sistema').order('sistema', { ascending: false }).order('nome');
  return error || !data?.length ? PADRAO : data;
}
async function pub(u) {
  if (!u) return (cache = null);
  if (cache?.id === u.id) return cache;
  const { data, error } = await sb.from('membros').select('perfil,nome,trocar_senha').eq('user_id', u.id).maybeSingle();
  // 42703 = banco ainda sem as colunas de perfil (schema.sql novo não rodado): mantém o acesso antigo; quem barra é o RLS
  if (error && error.code !== '42703') throw new Error(error.message);
  cache = comPerfil({ id: u.id, email: u.email, perfil: error ? 'admin' : data?.perfil || null, nome: data?.nome || '', trocarSenha: !!data?.trocar_senha }, await perfis());
  return cache;
}

export default {
  perfis,
  // sem as tabelas (schema.sql novo não rodado) vale o limite padrão
  async getLimite() { const { data } = await sb.from('config').select('limite').eq('id', 1).maybeSingle(); return data?.limite || LIMITE_PADRAO; },
  async setLimite(limite) {
    if (!ok(await sb.from('config').update({ limite }).eq('id', 1).select('limite')).length) throw new Error('Só o administrador muda o limite.');
  },
  async excluidos() { return ok(await sb.from('excluidos').select('*').order('quando', { ascending: false })); },
  async getUser() { const { data } = await sb.auth.getSession(); return pub(data.session?.user); },
  async signIn(email, senha) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) {
      const txt = { invalid_credentials: 'E-mail ou senha inválidos.', email_not_confirmed: 'E-mail não confirmado. Confirme o usuário no Supabase.' };
      throw new Error(txt[error.code] || `Falha no login: ${error.message}`);
    }
    cache = null;
    return pub(data.user);
  },
  async signOut() { cache = null; await sb.auth.signOut(); },
  async trocarSenha(atual, nova) {
    const { data } = await sb.auth.getSession();
    const { error: e1 } = await sb.auth.signInWithPassword({ email: data.session.user.email, password: atual });
    if (e1) throw new Error('Senha atual incorreta.');
    const { error } = await sb.auth.updateUser({ password: nova });
    if (error) throw new Error(error.code === 'same_password' ? 'A nova senha precisa ser diferente da atual.' : error.message);
    await sb.rpc('senha_trocada');
    cache = null;
  },
  // ações de administrador (Edge Function supabase/functions/usuarios)
  async usuarios(acao, dados = {}) {
    const { data, error } = await sb.functions.invoke('usuarios', { body: { acao, ...dados } });
    if (!error) return data;
    const corpo = await error.context?.json?.().catch(() => null);
    if (corpo?.erro) throw new Error(corpo.erro);
    throw new Error('Não consegui falar com a função "usuarios" no Supabase. Publique supabase/functions/usuarios (veja supabase/README.md).');
  },

  async listBooks() {
    const rows = ok(await sb.from('books').select('id,status,updated_at,data').order('updated_at', { ascending: false }));
    return rows.map((r) => ({ id: r.id, status: r.status, title: r.data?.title || r.data?.titulo || '', updatedAt: r.updated_at, data: { ...r.data, id: r.id } }));
  },
  async getBook(id) {
    const r = ok(await sb.from('books').select('id,data,updated_at').eq('id', id).maybeSingle());
    return r ? { ...r.data, id: r.id, _v: r.updated_at } : null; // _v: versão para detectar edição concorrente
  },
  async saveBook(book) {
    book.id ||= crypto.randomUUID();
    const { _v, ...data } = book;
    data.updatedAt = new Date().toISOString();
    const row = { data, status: data.status || 'previa' };
    let r;
    if (_v) {
      r = ok(await sb.from('books').update(row).eq('id', book.id).eq('updated_at', _v).select('updated_at'));
      if (!r.length) throw new Error('Este book foi alterado por outra pessoa. Recarregue a página.');
    } else r = ok(await sb.from('books').insert({ id: book.id, ...row }).select('updated_at'));
    book.updatedAt = data.updatedAt;
    book._v = r[0].updated_at;
    return book;
  },
  async deleteBook(id) {
    // a linha primeiro: se o banco recusar, as fotos continuam lá
    const del = ok(await sb.from('books').delete().eq('id', id).select('id'));
    if (!del.length) throw new Error('O banco não deixou excluir: falta o pedido de exclusão, ou rodar supabase/schema.sql.');
    const files = ok(await bucket().list(id, { limit: 1000 }));
    if (files.length) ok(await bucket().remove(files.map((f) => `${id}/${f.name}`)));
    for (const f of files) this._drop(`${id}/${f.name}`);
  },

  async putAsset(bookId, blob, { name, w, h } = {}) {
    const assetId = crypto.randomUUID();
    ok(await bucket().upload(`${bookId}/${assetId}`, blob, {
      contentType: blob.type || undefined,
      metadata: { name, w, h },
    }));
    return assetId;
  },
  async getAssetBlob(bookId, assetId) {
    return ok(await bucket().download(`${bookId}/${assetId}`)); // sem cache: books grandes estourariam a memória
  },
  async getAssetUrl(bookId, assetId) {
    const k = `${bookId}/${assetId}`;
    if (!urls.has(k)) urls.set(k, URL.createObjectURL(await this.getAssetBlob(bookId, assetId)));
    return urls.get(k);
  },
  async deleteAsset(bookId, assetId) {
    this._drop(`${bookId}/${assetId}`);
    ok(await bucket().remove([`${bookId}/${assetId}`]));
  },
  _drop(k) {
    if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  },
};
