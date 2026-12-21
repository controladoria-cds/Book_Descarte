# HANDOFF
- Site pronto e publicado: https://controladoria-cds.github.io/Book_Descarte/ (main, GitHub Pages, modo local/IndexedDB; Supabase adiado).
- Pedido novo: (1) design cinza com traços azul-escuro; (2) Criação: prévia dos slides na lateral direita ao importar, com reordenar slides e mover imagens entre slides; (3) bloco "2. Dados do descarte" mais enxuto (mesmos campos); (4) ver slides sendo montados ao vivo conforme preenche.
- Onde mexer: `src/style.css` (tokens), `src/ui/criacao.js` (+ `livro.js` tem prévia), `src/book/slides.js` buildSlides, `render-canvas.js`.
- Teste e2e: `../e2e/e2e2.mjs` (puppeteer-core + Edge, dev server `node node_modules/vite/bin/vite.js --port 5173`).
- Não matar processos do Edge do usuário; só os do puppeteer. Push: `git -c http.proxyAuthMethod=negotiate push`.
- Hook corta saída >8KB: usar arquivo + Read com limit.
- Feito (ajustes UI): tema azul escuro; Criação com prévia ao vivo em `src/ui/slidepanel.js` (arrastar fotos entre slides/seções, ↑↓ e remover slide); fotos do checklist em memória como bytes (`mem:N`) até "Gerar prévia"; bloco 2 compacto (grade 4 col).
- Testes: `../e2e/e2e2.mjs` e `e2e3.mjs` conectam ao Edge headless já aberto na porta 9336 (`msedge --headless=new --no-first-run --remote-debugging-port=9336 --user-data-dir=<tmp>`); puppeteer.launch falha aqui.
