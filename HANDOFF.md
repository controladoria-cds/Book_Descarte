# HANDOFF
- Site: https://controladoria-cds.github.io/Book_Descarte/ (push na main publica; Supabase ligado, login ok).
- 2026-12-22: menu em trilho abre/fecha, visual Barlow/papel quente, perfis admin/controladoria/consultor, Usuários, trocar senha.
- Importar em lote (partes 1 e 2): `src/ui/importar.js` + `src/parse/{classify,ocr}.js`; OCR servido pelo site (`public/tessdata`).
- Falta o usuário: rodar `supabase/schema.sql` de novo e publicar a Edge Function `usuarios` (`supabase/README.md`). Nada testado contra Supabase real.
- Falta: conferir gravação de book no Supabase e desligar cadastro público.
- Testes: `../e2e/e2e6.mjs` (menu, perfis, importação), `shot.mjs` (telas); Edge headless 9336 com `--disable-extensions`.
- Dev: `preview_start book-dev`. Push: `git -c http.proxyAuthMethod=negotiate push origin HEAD:main`.
- Não matar Edge do usuário. Saída >8KB: arquivo + Read com limit. Sem rm -rf.
