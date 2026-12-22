# supabase
- `schema.sql`: tabelas, perfis (`membros.perfil`), RLS, trava da parte 1. Rodar no SQL Editor (pode repetir).
- `functions/usuarios/index.ts`: criar/alterar/remover usuários (só admin, service role).
  - Publicar: Edge Functions > Deploy a new function > Via Editor > nome `usuarios` > colar > Deploy.
- Perfis: `admin` (tudo), `controladoria` (cria book e parte 2; não destrava parte 1), `consultor` (só consulta/exporta).
