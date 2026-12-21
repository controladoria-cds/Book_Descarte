# Book de Descarte
Site para montar e acompanhar o book de descarte (PPTX + PDF).

- `src/` código (ver README de cada pasta)
- `public/assets/` fundos Seara (capa e conteúdo)
- `supabase/` schema SQL (rodar no SQL Editor)
- `scripts/` testes em Node (`test-pptx.mjs`, `test-pdf.mjs`)
- `.github/workflows/pages.yml` deploy

## Rodar
`npm i` e `npm run dev`. Sem `.env` roda local (IndexedDB). Com `.env` (veja `.env.example`) usa Supabase + login.

## Publicar
Settings > Pages > Source = GitHub Actions. Secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
