# Book de Descarte
- Site Vite JS vanilla: Acompanhamento + Criação; gera book PPTX/PDF no padrão Seara.
- Comandos: `npm run dev` | `npm run build`. Deploy: push na main (Actions -> Pages).
- Fluxo: book(dados) -> `src/book/slides.js` buildSlides -> `render-canvas.js` (prévia/PDF) e `export-pptx.js` (PPTX).
- Banco: `src/store` (Supabase se `.env` tiver VITE_SUPABASE_*, senão IndexedDB). Schema: `supabase/schema.sql`.
- Parte 1 travada depois de criada; só parte 2 e pendências "aguardando" editam.
- Memorial de pesagem: `src/book/memorial.js` (fórmulas da planilha BALANÇA).
- Contexto de produto: PRODUCT.md. Não commitar `.env` nem `public/_test`.
- Hook corta saída >8KB: use arquivo + Read com limit.
