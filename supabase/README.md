# supabase
- `schema.sql`: tabelas, perfis (`membros.perfil`), RLS, trava da parte 1. Rodar no SQL Editor (pode repetir).
- `functions/usuarios/index.ts`: criar/alterar/remover usuários (só admin, service role).
  - Publicar: Edge Functions > Deploy a new function > Via Editor > nome `usuarios` > colar > Deploy.
- Perfis (tabela `perfis`): `admin`, `controladoria` (cria, analisa, envia p/ assinatura), `logistica` (cria e corrige), `consultor`; outros são criados pelo dono na aba Usuários.
