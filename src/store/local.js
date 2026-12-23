// Backend local: IndexedDB (idb-keyval). Auth fake.
import { createStore, get, set, del, keys, delMany } from 'idb-keyval';
import { comPerfil, PADRAO } from '../ui/perfis.js';
import { LIMITE_PADRAO } from '../book/model.js';

const db = createStore('book-descarte', 'kv');
const user = { id: 'local', email: 'local' };
const listeners = new Set();
const urls = new Map(); // `${bookId}/${assetId}` -> objectURL
const blobs = new Map(); // cache em memoria

const bk = (id) => `book:${id}`;
const ak = (b, a) => `asset:${b}/${a}`;

export default {
  // modo local não tem segurança: o perfil pode ser simulado (testes) em localStorage.perfilLocal
  async perfis() { return PADRAO; },
  async getLimite() { return (await get('limite', db)) || LIMITE_PADRAO; },
  async setLimite(limite) { await set('limite', limite, db); },
  async excluidos() { return (await get('excluidos', db)) || []; },
  async getUser() { return comPerfil({ ...user, perfil: localStorage.getItem('perfilLocal') || 'admin' }); },
  async trocarSenha() { throw new Error('Modo local não tem senha.'); },
  async usuarios() { throw new Error('Usuários só existem com o Supabase ligado.'); },
  async signIn() { listeners.forEach((cb) => cb(user)); return user; },
  async signOut() { listeners.forEach((cb) => cb(user)); },
  onAuth(cb) { listeners.add(cb); return () => listeners.delete(cb); },

  async listBooks() {
    const ks = (await keys(db)).filter((k) => String(k).startsWith('book:'));
    const books = await Promise.all(ks.map((k) => get(k, db)));
    return books
      .filter(Boolean)
      .map((b) => ({ id: b.id, status: b.status || 'previa', title: b.title || b.titulo || '', updatedAt: b.updatedAt, data: b }))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  },
  async getBook(id) { return (await get(bk(id), db)) || null; },
  async saveBook(book) {
    book.id ||= crypto.randomUUID();
    book.updatedAt = new Date().toISOString();
    await set(bk(book.id), book, db);
    return book;
  },
  async deleteBook(id) {
    const b = await get(bk(id), db);
    if (b?.status === 'completo') {
      const reg = { id, filial: b.part1?.filial, oe: b.part1?.oe, data_carregamento: b.part1?.data, pedido_por: b.exclusao?.quem, aprovado_por: user.email, quando: new Date().toISOString() };
      await set('excluidos', [reg, ...((await get('excluidos', db)) || [])], db);
    }
    const ks = (await keys(db)).filter((k) => String(k).startsWith(`asset:${id}/`));
    ks.forEach((k) => this._drop(String(k).slice(6)));
    await delMany([bk(id), ...ks], db);
  },

  async putAsset(bookId, blob, { name, w, h } = {}) {
    const assetId = crypto.randomUUID();
    await set(ak(bookId, assetId), { blob, name, w, h }, db);
    blobs.set(`${bookId}/${assetId}`, blob);
    return assetId;
  },
  async getAssetBlob(bookId, assetId) {
    const k = `${bookId}/${assetId}`;
    if (!blobs.has(k)) {
      const r = await get(ak(bookId, assetId), db);
      if (!r) throw new Error('Arquivo não encontrado.');
      blobs.set(k, r.blob);
    }
    return blobs.get(k);
  },
  async getAssetUrl(bookId, assetId) {
    const k = `${bookId}/${assetId}`;
    if (!urls.has(k)) urls.set(k, URL.createObjectURL(await this.getAssetBlob(bookId, assetId)));
    return urls.get(k);
  },
  async deleteAsset(bookId, assetId) {
    this._drop(`${bookId}/${assetId}`);
    await del(ak(bookId, assetId), db);
  },
  _drop(k) {
    blobs.delete(k);
    if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  },
};
