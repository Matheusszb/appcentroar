-- Execute no SQL Editor de um projeto Supabase exclusivo da Centro Ar.
-- Crie o primeiro usuário em Authentication > Users e, depois, insira o UUID dele em public.admins.
create extension if not exists pgcrypto;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text, phone text, whatsapp text, address text, number text,
  neighborhood text, city text, complement text, reference text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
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
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  client_snapshot jsonb not null default '{}'::jsonb,
  scheduled_date date, start_time time, end_time time,
  technician text, description text, priority text,
  status text not null default 'agendado' check (status in ('agendado','pendente','em andamento','concluído','cancelado')),
  service_types text[] not null default '{}', equipment jsonb not null default '[]'::jsonb,
  notes jsonb not null default '{}'::jsonb, finance jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.service_photos (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  category text not null default 'Adicional', path text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  company jsonb not null default '{}'::jsonb,
  service_types text[] not null default array['Instalação','Limpeza','Higienização','Manutenção preventiva','Manutenção corretiva','Troca de aparelho','Retirada de aparelho','Reinstalação','Diagnóstico técnico','Recarga de gás refrigerante','Visita técnica','Orçamento','Outros'],
  technicians text[] not null default '{}',
  reminders jsonb not null default '{"appointments":1,"maintenance":7,"warranty":7}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.sent_notifications (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  kind text not null,
  send_date date not null,
  unique(subscription_id, service_id, kind, send_date)
);

create index if not exists services_date_idx on public.services(scheduled_date, start_time);
create index if not exists services_status_idx on public.services(status);
create index if not exists services_client_idx on public.services(client_id);
create index if not exists photos_service_idx on public.service_photos(service_id);
create index if not exists clients_name_idx on public.clients(lower(name));
create index if not exists deliveries_client_idx on public.deliveries(client_id);
create index if not exists deliveries_pending_date_idx on public.deliveries(expected_date) where status = 'pendente';
create index if not exists warranties_ends_on_idx on public.warranties(ends_on desc);
create index if not exists warranties_client_idx on public.warranties(client_id);
create index if not exists warranties_parent_idx on public.warranties(parent_id);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
drop trigger if exists clients_touch on public.clients;
create trigger clients_touch before update on public.clients for each row execute function public.touch_updated_at();
drop trigger if exists deliveries_touch on public.deliveries;
create trigger deliveries_touch before update on public.deliveries for each row execute function public.touch_updated_at();
drop trigger if exists warranties_touch on public.warranties;
create trigger warranties_touch before update on public.warranties for each row execute function public.touch_updated_at();
drop trigger if exists services_touch on public.services;
create trigger services_touch before update on public.services for each row execute function public.touch_updated_at();
drop trigger if exists settings_touch on public.app_settings;
create trigger settings_touch before update on public.app_settings for each row execute function public.touch_updated_at();

alter table public.admins enable row level security;
alter table public.clients enable row level security;
alter table public.deliveries enable row level security;
alter table public.warranties enable row level security;
alter table public.services enable row level security;
alter table public.service_photos enable row level security;
alter table public.app_settings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.sent_notifications enable row level security;

revoke all on public.admins, public.clients, public.services, public.service_photos, public.app_settings from anon;
revoke all on public.deliveries from anon, authenticated;
revoke all on public.warranties from anon, authenticated;
revoke all on public.push_subscriptions, public.sent_notifications from anon;
grant select on public.admins to authenticated;
grant select, insert, update, delete on public.clients, public.services, public.service_photos, public.app_settings to authenticated;
grant select, insert, update, delete on public.deliveries to authenticated;
grant select, insert, update, delete on public.warranties to authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;

create policy "admins can see own membership" on public.admins for select to authenticated
using (user_id = (select auth.uid()));
create policy "admins manage clients" on public.clients for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins manage deliveries" on public.deliveries for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins manage warranties" on public.warranties for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins manage services" on public.services for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins manage photo records" on public.service_photos for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins manage settings" on public.app_settings for all to authenticated
using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins read own push subscriptions" on public.push_subscriptions for select to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins create own push subscriptions" on public.push_subscriptions for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins delete own push subscriptions" on public.push_subscriptions for delete to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-photos', 'service-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "admins read private photos" on storage.objects for select to authenticated
using (bucket_id = 'service-photos' and exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins upload private photos" on storage.objects for insert to authenticated
with check (bucket_id = 'service-photos' and exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "admins delete private photos" on storage.objects for delete to authenticated
using (bucket_id = 'service-photos' and exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

select cron.schedule(
  'centro-ar-purge-expired-warranties',
  '5 * * * *',
  $$delete from public.warranties
    where ends_on <= ((now() at time zone 'America/Sao_Paulo')::date - 20)$$
);

-- Depois de criar o usuário administrativo pelo painel Supabase, execute separadamente:
-- insert into public.admins (user_id) values ('UUID-DO-USUARIO');
