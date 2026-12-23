-- Como rodar: Supabase > SQL Editor > New query > cole tudo > Run. Pode rodar de novo.
-- Usuarios: criados pela tela "Usuarios" do site (precisa da Edge Function supabase/functions/usuarios).
-- Desligue signups publicos em Authentication > Sign In / Providers > "Allow new users to sign up" = off.
-- Acesso so para quem esta em public.membros. Quem ja era membro antes dos perfis vira admin.

create table if not exists public.membros (user_id uuid primary key references auth.users on delete cascade);
alter table public.membros add column if not exists perfil text check (perfil in ('admin', 'controladoria', 'consultor'));
alter table public.membros add column if not exists nome text not null default '';
alter table public.membros add column if not exists email text not null default '';
alter table public.membros add column if not exists trocar_senha boolean not null default false;
update public.membros set perfil = 'admin' where perfil is null;
update public.membros m set email = u.email from auth.users u where u.id = m.user_id and m.email = '';
alter table public.membros alter column perfil set default 'consultor';
alter table public.membros alter column perfil set not null;
alter table public.membros enable row level security;

create or replace function public.is_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where user_id = auth.uid()) $$;

create or replace function public.meu_perfil() returns text
language sql stable security definer set search_path = public as $$
  select perfil from public.membros where user_id = auth.uid() $$;

-- cada um le so a propria linha; alterar membros e so pela Edge Function (service role)
drop policy if exists membros_proprio on public.membros;
create policy membros_proprio on public.membros for select to authenticated using (user_id = auth.uid());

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

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists books_updated_at on public.books;
create trigger books_updated_at before update on public.books
for each row execute function public.set_updated_at();

-- Parte 1 travada tambem no banco: depois de criada, so as pendencias do carregamento, ou um
-- destravamento (so admin) que grave uma entrada nova no historico com motivo. O historico so cresce.
create or replace function public.trava_parte1() returns trigger
language plpgsql as $$
declare
  h0 jsonb := coalesce(old.data->'historico', '[]');
  h1 jsonb := coalesce(new.data->'historico', '[]');
  n int := jsonb_array_length(coalesce(old.data->'historico', '[]'));
begin
  if (select coalesce(jsonb_agg(e order by i), '[]') from jsonb_array_elements(h1) with ordinality x(e, i) where i <= n) <> h0 then
    raise exception 'Historico nao pode ser alterado';
  end if;
  if jsonb_array_length(h1) > n then
    if public.meu_perfil() is distinct from 'admin' then
      raise exception 'So o administrador destrava a parte 1';
    end if;
    if length(trim(coalesce(h1->-1->>'motivo', ''))) >= 5 and h1->-1->>'quem' = auth.jwt()->>'email' then
      return new;
    end if;
  end if;
  if (old.data->'part1') - 'assets' is distinct from (new.data->'part1') - 'assets'
     or (old.data->'part1'->'assets') - '{veiculoBalanca,histExpedicao}'::text[]
        is distinct from (new.data->'part1'->'assets') - '{veiculoBalanca,histExpedicao}'::text[]
     -- as duas pendências só recebem arquivos; o que já entrou não sai sem destravar
     or exists (select 1 from unnest(array['veiculoBalanca', 'histExpedicao']) k
       where not coalesce(new.data->'part1'->'assets'->k, '[]') @> coalesce(old.data->'part1'->'assets'->k, '[]')) then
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
create policy books_insert on public.books for insert to authenticated with check (public.meu_perfil() in ('admin', 'controladoria'));
create policy books_update on public.books for update to authenticated using (public.meu_perfil() in ('admin', 'controladoria')) with check (public.meu_perfil() in ('admin', 'controladoria'));
-- so o administrador apaga, e so book aguardando: completo nunca (apagaria o historico)
create policy books_delete on public.books for delete to authenticated using (public.meu_perfil() = 'admin' and status = 'aguardando');

-- Bucket privado para fotos/arquivos: caminho {bookId}/{assetId}
insert into storage.buckets (id, name, public) values ('book-assets', 'book-assets', false)
on conflict (id) do update set public = false;

drop policy if exists assets_select on storage.objects;
drop policy if exists assets_insert on storage.objects;
drop policy if exists assets_update on storage.objects;
drop policy if exists assets_delete on storage.objects;
create policy assets_select on storage.objects for select to authenticated using (bucket_id = 'book-assets' and public.is_membro());
create policy assets_insert on storage.objects for insert to authenticated with check (bucket_id = 'book-assets' and public.meu_perfil() in ('admin', 'controladoria'));
create policy assets_update on storage.objects for update to authenticated using (bucket_id = 'book-assets' and public.meu_perfil() = 'admin') with check (bucket_id = 'book-assets' and public.meu_perfil() = 'admin');
create policy assets_delete on storage.objects for delete to authenticated using (bucket_id = 'book-assets' and public.meu_perfil() = 'admin');
