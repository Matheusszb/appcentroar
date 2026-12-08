-- Execute no SQL Editor do projeto Centro Ar que ja usa o app.
-- Para um projeto novo, use apenas setup.sql.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create table if not exists public.warranties (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  parent_id uuid references public.warranties(id) on delete set null,
  issued_on date not null,
  starts_on date not null,
  ends_on date not null,
  form jsonb not null check (jsonb_typeof(form) = 'object'),
  company jsonb not null check (jsonb_typeof(company) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint warranties_dates_check check (ends_on >= starts_on)
);
create index if not exists warranties_ends_on_idx on public.warranties(ends_on desc);
create index if not exists warranties_client_idx on public.warranties(client_id);
create index if not exists warranties_parent_idx on public.warranties(parent_id);
drop trigger if exists warranties_touch on public.warranties;
create trigger warranties_touch before update on public.warranties for each row execute function public.touch_updated_at();
alter table public.warranties enable row level security;
revoke all on public.warranties from anon, authenticated;
grant select, insert, update, delete on public.warranties to authenticated;
drop policy if exists "admins manage warranties" on public.warranties;
create policy "admins manage warranties" on public.warranties for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

-- Roda a cada hora; o horario local de Sao Paulo define o 20o dia.
-- Agendar pelo mesmo nome atualiza o job em execucoes futuras deste script.
select cron.schedule(
  'centro-ar-purge-expired-warranties',
  '5 * * * *',
  $$delete from public.warranties
    where ends_on <= ((now() at time zone 'America/Sao_Paulo')::date - 20)$$
);
