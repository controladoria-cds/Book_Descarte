-- Como rodar: Supabase > SQL Editor > New query > cole tudo > Run.
-- Usuarios: crie em Authentication > Users (Add user). Desligue signups publicos em
-- Authentication > Providers > Email > "Allow new users to sign up" = off.
-- Acesso so para quem esta em public.membros (defesa extra caso o signup fique ligado).
-- Depois de criar os usuarios, rode (uma vez, e a cada usuario novo):
--   insert into public.membros select id from auth.users on conflict do nothing;

create table if not exists public.membros (user_id uuid primary key references auth.users on delete cascade);
alter table public.membros enable row level security; -- sem policies: so o SQL Editor mexe

create or replace function public.is_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where user_id = auth.uid()) $$;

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

-- Parte 1 travada tambem no banco: so as pendencias do carregamento podem ser preenchidas depois.
create or replace function public.trava_parte1() returns trigger
language plpgsql as $$
begin
  if (old.data->'part1') - 'assets' is distinct from (new.data->'part1') - 'assets'
     or (old.data->'part1'->'assets') - '{veiculoBalanca,histExpedicao}'::text[]
        is distinct from (new.data->'part1'->'assets') - '{veiculoBalanca,histExpedicao}'::text[] then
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
create policy books_insert on public.books for insert to authenticated with check (public.is_membro());
create policy books_update on public.books for update to authenticated using (public.is_membro()) with check (public.is_membro());
create policy books_delete on public.books for delete to authenticated using (public.is_membro());

-- Bucket privado para fotos/arquivos: caminho {bookId}/{assetId}
insert into storage.buckets (id, name, public) values ('book-assets', 'book-assets', false)
on conflict (id) do update set public = false;

drop policy if exists assets_select on storage.objects;
drop policy if exists assets_insert on storage.objects;
drop policy if exists assets_update on storage.objects;
drop policy if exists assets_delete on storage.objects;
create policy assets_select on storage.objects for select to authenticated using (bucket_id = 'book-assets' and public.is_membro());
create policy assets_insert on storage.objects for insert to authenticated with check (bucket_id = 'book-assets' and public.is_membro());
create policy assets_update on storage.objects for update to authenticated using (bucket_id = 'book-assets' and public.is_membro()) with check (bucket_id = 'book-assets' and public.is_membro());
create policy assets_delete on storage.objects for delete to authenticated using (bucket_id = 'book-assets' and public.is_membro());
