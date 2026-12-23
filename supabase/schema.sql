-- Como rodar: Supabase > SQL Editor > New query > cole tudo > Run. Pode rodar de novo.
-- Usuarios: criados pela tela "Usuarios" do site (precisa da Edge Function supabase/functions/usuarios).
-- Desligue signups publicos em Authentication > Sign In / Providers > "Allow new users to sign up" = off.
-- Acesso so para quem esta em public.membros. Quem ja era membro antes dos perfis vira admin.

create table if not exists public.membros (user_id uuid primary key references auth.users on delete cascade);
alter table public.membros add column if not exists perfil text;
alter table public.membros add column if not exists nome text not null default '';
alter table public.membros add column if not exists email text not null default '';
alter table public.membros add column if not exists trocar_senha boolean not null default false;

-- perfis e o que cada um pode: criar | analisar | destravar | excluir
create table if not exists public.perfis (
  id text primary key,
  nome text not null unique,
  pode text[] not null default '{}',
  sistema boolean not null default false
);
insert into public.perfis (id, nome, pode, sistema) values
  ('admin', 'Administrador', '{criar,analisar,destravar,excluir}', true),
  ('controladoria', 'Controladoria', '{criar,analisar}', true),
  ('logistica', 'Logística', '{criar}', true),
  ('consultor', 'Consultor', '{}', true)
on conflict (id) do update set nome = excluded.nome, pode = excluded.pode, sistema = true;

update public.membros set perfil = 'admin' where perfil is null;
update public.membros m set email = u.email from auth.users u where u.id = m.user_id and m.email = '';
alter table public.membros alter column perfil set default 'consultor';
alter table public.membros alter column perfil set not null;
alter table public.membros drop constraint if exists membros_perfil_check;
alter table public.membros drop constraint if exists membros_perfil_fk;
alter table public.membros add constraint membros_perfil_fk foreign key (perfil) references public.perfis (id);
alter table public.membros enable row level security;

create or replace function public.is_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where user_id = auth.uid()) $$;

create or replace function public.pode(acao text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m join public.perfis p on p.id = m.perfil
    where m.user_id = auth.uid() and acao = any (p.pode)) $$;

-- cada um le so a propria linha; alterar membros e perfis e so pela Edge Function (service role)
drop policy if exists membros_proprio on public.membros;
create policy membros_proprio on public.membros for select to authenticated using (user_id = auth.uid());
alter table public.perfis enable row level security;
drop policy if exists perfis_select on public.perfis;
create policy perfis_select on public.perfis for select to authenticated using (public.is_membro());

create or replace function public.senha_trocada() returns void
language sql security definer set search_path = public as $$
  update public.membros set trocar_senha = false where user_id = auth.uid() $$;

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  data jsonb not null,
  status text not null default 'previa',
  updated_at timestamptz default now(),
  created_by uuid default auth.uid()
);

-- o navegador nao manda no que o banco confere: status dentro dos dados espelha a coluna,
-- book novo nasce sem historico nem parte 2, e id/autor nao mudam
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  new.data = jsonb_set(new.data, '{status}', to_jsonb(new.status));
  if tg_op = 'INSERT' then
    new.data = (new.data - '{historico,revisoes,devolucao,exclusao}'::text[]) || '{"part2": {"assets": {}}}'::jsonb;
  else
    new.id = old.id;
    new.created_by = old.created_by;
  end if;
  return new;
end $$;
drop trigger if exists books_updated_at on public.books;
drop trigger if exists books_trava_p1 on public.books;
-- antes a parte 2 completa ia direto para a assinatura final: esses voltam para passar pela Controladoria
update public.books set status = 'aguardando', data = jsonb_set(data, '{status}', '"aguardando"')
  where status = 'assinatura2' and not coalesce(data->'revisoes', '[]') @> '[{"tipo": "aprovado2"}]';
create trigger books_updated_at before insert or update on public.books
for each row execute function public.set_updated_at();

-- Fluxo do book, tambem travado no banco:
--   analise (Controladoria) -> retorno (Logistica corrige) -> analise -> assinatura
--   -> aguardando (parte 2) -> analise2 (Controladoria) -> retorno2 (Logistica corrige) -> analise2
--   -> assinatura2 (assinatura final) -> completo (nao muda mais)
-- A parte 1 so muda no retorno, nas pendencias do carregamento, ou num destravamento que grave
-- uma entrada nova no historico com motivo. Historico e revisoes so crescem.
create or replace function public.trava_parte1() returns trigger
language plpgsql as $$
declare
  k text;
  n int;
  mudou boolean := new.status is distinct from old.status;
begin
  foreach k in array array['historico', 'revisoes'] loop
    n := jsonb_array_length(coalesce(old.data->k, '[]'));
    if (select coalesce(jsonb_agg(e order by i), '[]') from jsonb_array_elements(coalesce(new.data->k, '[]')) with ordinality x(e, i) where i <= n)
       <> coalesce(old.data->k, '[]') then
      raise exception 'Historico nao pode ser alterado';
    end if;
    -- entrada nova so em nome de quem esta logado
    if exists (select 1 from jsonb_array_elements(coalesce(new.data->k, '[]')) with ordinality x(e, i)
               where i > n and e->>'quem' is distinct from auth.jwt()->>'email') then
      raise exception 'Historico so em nome do proprio usuario';
    end if;
  end loop;
  -- toda mudanca de etapa deixa exatamente um registro no andamento
  if jsonb_array_length(coalesce(new.data->'revisoes', '[]')) - jsonb_array_length(coalesce(old.data->'revisoes', '[]'))
     <> (case when mudou then 1 else 0 end) then
    raise exception 'Registro do andamento invalido';
  end if;

  if new.status is distinct from old.status and not (
       (old.status = 'analise' and new.status in ('retorno', 'assinatura') and public.pode('analisar'))
    or (old.status = 'retorno' and new.status = 'analise' and public.pode('criar'))
    or (old.status = 'assinatura' and new.status = 'aguardando' and public.pode('analisar'))
    or (old.status in ('aguardando', 'retorno2') and new.status = 'analise2' and public.pode('criar'))
    or (old.status = 'analise2' and new.status in ('retorno2', 'assinatura2') and public.pode('analisar'))
    or (old.status = 'assinatura2' and new.status = 'completo' and public.pode('analisar'))
  ) then
    raise exception 'Seu perfil nao pode mudar o book para esta etapa';
  end if;
  if new.status = old.status and not (
       (old.status in ('analise', 'assinatura', 'analise2', 'assinatura2') and (public.pode('analisar') or public.pode('destravar')))
    or (old.status in ('retorno', 'aguardando', 'retorno2') and (public.pode('criar') or public.pode('destravar')))
    or (old.status = 'completo' and (public.pode('criar') or public.pode('analisar') or public.pode('destravar') or public.pode('excluir')))
  ) then
    raise exception 'Book em analise: aguarde a Controladoria';
  end if;
  -- pedido de exclusao: a Controladoria pede (em seu nome) num book completo; o administrador tira se recusar
  if old.data->'exclusao' is distinct from new.data->'exclusao' and not (
       (old.status = 'completo' and old.data->'exclusao' is null and public.pode('analisar') and (new.data->'exclusao'->>'quem') is not distinct from (auth.jwt()->>'email'))
    or (new.data->'exclusao' is null and public.pode('excluir'))
  ) then
    raise exception 'Seu perfil nao pede nem recusa a exclusao deste book';
  end if;
  -- parte 2 so depois da assinatura, e travada enquanto a Controladoria analisa ou assina
  if old.status in ('analise', 'retorno', 'assinatura', 'analise2', 'assinatura2') and old.data->'part2' is distinct from new.data->'part2' then
    raise exception 'Parte 2 travada nesta etapa';
  end if;

  -- completo so recebe o pedido de exclusao e o botao de slides informativos
  if old.status = 'completo' and old.data - '{exclusao,semInformativos,updatedAt,status}'::text[]
       is distinct from new.data - '{exclusao,semInformativos,updatedAt,status}'::text[] then
    raise exception 'Book completo nao muda';
  end if;
  n := jsonb_array_length(coalesce(old.data->'historico', '[]'));
  if jsonb_array_length(coalesce(new.data->'historico', '[]')) > n then
    if not public.pode('destravar') then
      raise exception 'Seu perfil nao destrava a parte 1';
    end if;
    if length(trim(coalesce(new.data->'historico'->-1->>'motivo', ''))) >= 5 and new.data->'historico'->-1->>'quem' = auth.jwt()->>'email' then
      return new;
    end if;
  end if;
  if old.status = 'retorno' and public.pode('criar') then return new; end if;
  -- arquivo de pendencia so entra enquanto a parte 2 esta aberta
  if (old.status not in ('aguardando', 'retorno2') and old.data->'part1'->'assets' is distinct from new.data->'part1'->'assets')
     or (old.data->'part1') - 'assets' is distinct from (new.data->'part1') - 'assets'
     or (old.data->'part1'->'assets') - '{veiculoBalanca,histExpedicao}'::text[]
        is distinct from (new.data->'part1'->'assets') - '{veiculoBalanca,histExpedicao}'::text[]
     -- as duas pendencias so recebem arquivos; o que ja entrou nao sai sem destravar
     or exists (select 1 from unnest(array['veiculoBalanca', 'histExpedicao']) a
       where not coalesce(new.data->'part1'->'assets'->a, '[]') @> coalesce(old.data->'part1'->'assets'->a, '[]')) then
    raise exception 'Parte 1 travada';
  end if;
  return new;
end $$;
drop trigger if exists books_trava_p1 on public.books;
create trigger books_trava_p1 before update on public.books
for each row execute function public.trava_parte1();

alter table public.books enable row level security;

drop policy if exists books_select on public.books;
drop policy if exists books_insert on public.books;
drop policy if exists books_update on public.books;
drop policy if exists books_delete on public.books;
create policy books_select on public.books for select to authenticated using (public.is_membro());
-- book novo sempre entra para analise
create policy books_insert on public.books for insert to authenticated with check (public.pode('criar') and status = 'analise');
create policy books_update on public.books for update to authenticated
  using (public.pode('criar') or public.pode('analisar') or public.pode('destravar') or public.pode('excluir'))
  with check (public.pode('criar') or public.pode('analisar') or public.pode('destravar') or public.pode('excluir'));
-- completo so se apaga com o pedido de exclusao da Controladoria
create policy books_delete on public.books for delete to authenticated using (public.pode('excluir') and (status <> 'completo' or data->'exclusao' is not null));

-- limite de books finalizados guardados (o administrador ajusta na tela Configuracoes)
create table if not exists public.config (id int primary key default 1 check (id = 1), limite int not null default 3 check (limite between 1 and 500));
insert into public.config (id) values (1) on conflict do nothing;
alter table public.config enable row level security;
drop policy if exists config_select on public.config;
drop policy if exists config_update on public.config;
create policy config_select on public.config for select to authenticated using (public.is_membro());
create policy config_update on public.config for update to authenticated
  using (exists (select 1 from public.membros where user_id = auth.uid() and perfil = 'admin'))
  with check (exists (select 1 from public.membros where user_id = auth.uid() and perfil = 'admin'));

grant select, update on public.config to authenticated;

-- book novo: so abaixo do limite, e so se o anterior da filial ja estiver na assinatura final ou completo
create or replace function public.trava_novo() returns trigger
language plpgsql security definer set search_path = public as $$
declare maximo int;
begin
  select limite into maximo from public.config where id = 1 for update; -- um por vez
  if (select count(*) from public.books where status in ('assinatura2', 'completo')) >= maximo then
    raise exception 'Limite de % books finalizados: peca a exclusao de um antes de criar outro', maximo;
  end if;
  if exists (select 1 from public.books where status in ('analise', 'retorno', 'assinatura', 'aguardando', 'analise2', 'retorno2')
             and data->'part1'->>'filial' is not distinct from new.data->'part1'->>'filial') then
    raise exception 'A filial ja tem um book em andamento';
  end if;
  return new;
end $$;
drop trigger if exists books_trava_novo on public.books;
create trigger books_trava_novo before insert on public.books
for each row execute function public.trava_novo();

-- registro do que foi apagado depois de finalizado (ninguem edita)
create table if not exists public.excluidos (
  id uuid primary key, filial text, oe text, data_carregamento text,
  pedido_por text, aprovado_por text, quando timestamptz not null default now()
);
alter table public.excluidos enable row level security;
drop policy if exists excluidos_select on public.excluidos;
create policy excluidos_select on public.excluidos for select to authenticated using (public.is_membro());
grant select on public.excluidos to authenticated;
create or replace function public.registra_exclusao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'completo' then
    insert into public.excluidos (id, filial, oe, data_carregamento, pedido_por, aprovado_por)
    values (old.id, old.data->'part1'->>'filial', old.data->'part1'->>'oe', old.data->'part1'->>'data',
            old.data->'exclusao'->>'quem', auth.jwt()->>'email')
    on conflict (id) do nothing;
  end if;
  return old;
end $$;
drop trigger if exists books_registra_exclusao on public.books;
create trigger books_registra_exclusao after delete on public.books
for each row execute function public.registra_exclusao();

-- Bucket privado para fotos/arquivos: caminho {bookId}/{assetId}
insert into storage.buckets (id, name, public) values ('book-assets', 'book-assets', false)
on conflict (id) do update set public = false;

drop policy if exists assets_select on storage.objects;
drop policy if exists assets_insert on storage.objects;
drop policy if exists assets_update on storage.objects;
drop policy if exists assets_delete on storage.objects;
create policy assets_select on storage.objects for select to authenticated using (bucket_id = 'book-assets' and public.is_membro());
create policy assets_insert on storage.objects for insert to authenticated with check (bucket_id = 'book-assets' and (public.pode('criar') or public.pode('destravar')));
-- sem policy de update: arquivo enviado nao e sobrescrito
create policy assets_delete on storage.objects for delete to authenticated using (bucket_id = 'book-assets' and public.pode('excluir')
  and not exists (select 1 from public.books b where b.id::text = split_part(name, '/', 1) and b.status = 'completo'));

-- funcao antiga, sem uso
drop function if exists public.meu_perfil();
