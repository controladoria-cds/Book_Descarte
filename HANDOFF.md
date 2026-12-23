# HANDOFF
- Site: https://controladoria-cds.github.io/Book_Descarte/ (push na main publica; Supabase ligado, login ok).
- 2026-12-22: menu desliza no hover, visual branco gelo + azul, perfis, Usuários (lista + painel criar/editar), trocar senha.
- Importar em lote (partes 1 e 2): `src/ui/importar.js` + `src/parse/{classify,ocr}.js`; OCR servido pelo site (`public/tessdata`).
- Usuário confirmou "deu certo" (schema.sql + função `usuarios`).
- 2026-12-23: botão "Slides Informativos" (`book.semInformativos`); sem assinatura da 1ª etapa. Ideia futura: enviar etapa 1 para assinatura em outra ferramenta e só então liberar a parte 2.
- Falta: conferir gravação de book no Supabase e desligar cadastro público.
- Testes: `../e2e/e2e6.mjs` (menu, perfis, importação), `shot2.mjs` (menu, Usuários); Edge headless 9336 com `--disable-extensions`.
- Dev: `preview_start book-dev`. Push: `git -c http.proxyAuthMethod=negotiate push origin HEAD:main`.
- Não matar Edge do usuário. Saída >8KB: arquivo + Read com limit. Sem rm -rf.
