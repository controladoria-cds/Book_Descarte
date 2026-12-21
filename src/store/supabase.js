// Backend Supabase: auth e-mail/senha, tabela books, bucket privado book-assets.
import { createClient } from '@supabase/supabase-js';

const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
const bucket = () => sb.storage.from('book-assets');
const urls = new Map(); // `${bookId}/${assetId}` -> objectURL
const blobs = new Map();

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const pub = (u) => (u ? { id: u.id, email: u.email } : null);

export default {
  async getUser() { const { data } = await sb.auth.getSession(); return pub(data.session?.user); },
  async signIn(email, senha) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw new Error('E-mail ou senha inválidos.');
    return pub(data.user);
  },
  async signOut() { await sb.auth.signOut(); },
  onAuth(cb) {
    const { data } = sb.auth.onAuthStateChange((_e, s) => cb(pub(s?.user)));
    return () => data.subscription.unsubscribe();
  },

  async listBooks() {
    const rows = ok(await sb.from('books').select('id,status,updated_at,data').order('updated_at', { ascending: false }));
    return rows.map((r) => ({ id: r.id, status: r.status, title: r.data?.title || r.data?.titulo || '', updatedAt: r.updated_at, data: { ...r.data, id: r.id } }));
  },
  async getBook(id) {
    const r = ok(await sb.from('books').select('id,data').eq('id', id).maybeSingle());
    return r ? { ...r.data, id: r.id } : null;
  },
  async saveBook(book) {
    book.id ||= crypto.randomUUID();
    book.updatedAt = new Date().toISOString();
    ok(await sb.from('books').upsert({ id: book.id, data: book, status: book.status || 'previa', updated_at: book.updatedAt }));
    return book;
  },
  async deleteBook(id) {
    const files = ok(await bucket().list(id, { limit: 1000 }));
    if (files.length) ok(await bucket().remove(files.map((f) => `${id}/${f.name}`)));
    for (const f of files) this._drop(`${id}/${f.name}`);
    ok(await sb.from('books').delete().eq('id', id));
  },

  async putAsset(bookId, blob, { name, w, h } = {}) {
    const assetId = crypto.randomUUID();
    ok(await bucket().upload(`${bookId}/${assetId}`, blob, {
      contentType: blob.type || undefined,
      metadata: { name, w, h },
    }));
    blobs.set(`${bookId}/${assetId}`, blob);
    return assetId;
  },
  async getAssetBlob(bookId, assetId) {
    const k = `${bookId}/${assetId}`;
    if (!blobs.has(k)) blobs.set(k, ok(await bucket().download(k)));
    return blobs.get(k);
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
    blobs.delete(k);
    if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  },
};
