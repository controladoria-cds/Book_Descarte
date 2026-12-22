# HANDOFF
- Site: https://controladoria-cds.github.io/Book_Descarte/ (push na main publica; modo local; Supabase adiado).
- 2026-12-22: editor de fotos em tela cheia (botão "Editar" na Criação) em `src/ui/editor.js`; prévia lateral virou só leitura. Composição por slide = `ref.g`, lida por `grupos()` em `src/book/slides.js`.
- Parte 1 destravável no book (motivo obrigatório, `book.historico`, diff em `src/book/historico.js`; rota `#/editar/:id`).
- Supabase: falta o usuário criar o projeto, rodar `supabase/schema.sql` e pôr os 2 secrets no GitHub (o SQL do histórico nunca rodou).
- Testes: `../e2e/e2e4.mjs` (editor + export), `e2e5.mjs` (destravar + logos), `e2e3.mjs`; Edge headless na porta 9336 (`msedge --headless=new --no-first-run --remote-debugging-port=9336 --user-data-dir=<tmp>`).
- Dev: `node node_modules/vite/bin/vite.js --port 5173`. Push: `git -c http.proxyAuthMethod=negotiate push origin HEAD:main`.
- Não matar Edge do usuário. Saída >8KB: arquivo + Read com limit. Sem rm -rf.
