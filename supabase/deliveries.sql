-- Execute no SQL Editor do projeto Centro Ar que ja usa o app.
-- Para um projeto novo, use apenas setup.sql.
create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  brand text, model text not null check (length(trim(model)) > 0),
  quantity integer not null default 1 check (quantity > 0),
  expected_date date, received_date date,
  status text not null default 'pendente' check (status in ('pendente', 'recebido', 'cancelado')),
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint deliveries_received_date_check check (status <> 'recebido' or received_date is not null)
);
create index if not exists deliveries_client_idx on public.deliveries(client_id);
create index if not exists deliveries_pending_date_idx on public.deliveries(expected_date) where status = 'pendente';
drop trigger if exists deliveries_touch on public.deliveries;
create trigger deliveries_touch before update on public.deliveries for each row execute function public.touch_updated_at();
alter table public.deliveries enable row level security;
revoke all on public.deliveries from anon, authenticated;
grant select, insert, update, delete on public.deliveries to authenticated;
drop policy if exists "admins manage deliveries" on public.deliveries;
create policy "admins manage deliveries" on public.deliveries for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
