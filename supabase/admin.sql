-- Dux AI: админ панельге керек кестелер мен функциялар
-- Supabase -> SQL Editor ішіне түгел қойып, Run басыңыз.

-- ============ 1. Админдер ============
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;

-- Өзіңізді админ етіңіз (email-ді ауыстырыңыз):
-- insert into public.admins(user_id) select id from auth.users where email = 'СІЗДІҢ@EMAIL.COM';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ============ 2. Қолданушылардан келген хаттар ============
create table if not exists public.reports (
  id bigserial primary key,
  user_id uuid references auth.users on delete set null,
  email text,
  name text,
  body text not null,
  meta text,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
create index if not exists reports_status_idx on public.reports(status, created_at desc);
alter table public.reports enable row level security;

-- Қолданушы хат жібереді (email автоматты түрде аккаунттан алынады)
create or replace function public.submit_report(p_body text, p_meta text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if coalesce(length(trim(p_body)), 0) = 0 then raise exception 'Empty message'; end if;
  if (select count(*) from reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many messages today';
  end if;
  insert into reports(user_id, email, name, body, meta)
  select u.id, u.email, u.raw_user_meta_data->>'name', left(p_body, 4000), left(p_meta, 1000)
  from auth.users u where u.id = auth.uid()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_list_reports(p_status text default null, p_email text default null)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  return (
    select coalesce(json_agg(x), '[]'::json) from (
      select id, email, name, body, meta, status, admin_reply, created_at, replied_at
      from reports
      where (p_status is null or status = p_status)
        and (p_email is null or email ilike '%' || p_email || '%')
      order by created_at desc
      limit 200
    ) x
  );
end $$;

create or replace function public.admin_reply_report(p_id bigint, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  update reports set admin_reply = left(p_reply, 2000), status = 'answered', replied_at = now() where id = p_id;
end $$;

create or replace function public.admin_set_report_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  update reports set status = p_status where id = p_id;
end $$;

create or replace function public.admin_delete_report(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  delete from reports where id = p_id;
end $$;

-- ============ 3. Бұғаттау ============
create table if not exists public.banned_users (
  user_id uuid primary key references auth.users on delete cascade,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.banned_users enable row level security;

create or replace function public.admin_set_ban(p_user uuid, p_ban boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  if p_user = auth.uid() then raise exception 'You cannot ban yourself'; end if;
  if p_ban then
    insert into banned_users(user_id, reason) values (p_user, p_reason) on conflict (user_id) do nothing;
  else
    delete from banned_users where user_id = p_user;
  end if;
end $$;

-- ============ 4. Қолданушылар тізімі ============
create or replace function public.admin_list_users(p_query text default null, p_limit int default 50)
returns json language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  return (
    select coalesce(json_agg(x), '[]'::json) from (
      select u.id, u.email, u.raw_user_meta_data->>'name' as name,
             u.created_at, u.last_sign_in_at,
             (u.email_confirmed_at is not null) as confirmed,
             exists (select 1 from public.banned_users b where b.user_id = u.id) as banned,
             (select count(*) from public.reports r where r.user_id = u.id) as reports
      from auth.users u
      where p_query is null or p_query = ''
         or u.email ilike '%' || p_query || '%'
         or (u.raw_user_meta_data->>'name') ilike '%' || p_query || '%'
      order by u.created_at desc
      limit least(coalesce(p_limit, 50), 200)
    ) x
  );
end $$;

-- ============ 5. Статистика ============
create or replace function public.admin_stats()
returns json language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  return json_build_object(
    'users',        (select count(*) from auth.users),
    'new_today',    (select count(*) from auth.users where created_at >= date_trunc('day', now())),
    'new_week',     (select count(*) from auth.users where created_at >= now() - interval '7 days'),
    'active_today', (select count(*) from auth.users where last_sign_in_at >= date_trunc('day', now())),
    'reports_open', (select count(*) from public.reports where status = 'open'),
    'banned',       (select count(*) from public.banned_users)
  );
end $$;

-- ============ 6. Рұқсаттар ============
revoke all on function public.admin_list_reports(text, text), public.admin_reply_report(bigint, text),
  public.admin_set_report_status(bigint, text), public.admin_delete_report(bigint),
  public.admin_set_ban(uuid, boolean, text), public.admin_list_users(text, int), public.admin_stats(),
  public.submit_report(text, text)
  from public, anon;
grant execute on function public.admin_list_reports(text, text), public.admin_reply_report(bigint, text),
  public.admin_set_report_status(bigint, text), public.admin_delete_report(bigint),
  public.admin_set_ban(uuid, boolean, text), public.admin_list_users(text, int), public.admin_stats(),
  public.submit_report(text, text), public.is_admin()
  to authenticated;

-- ============ 7. Бан жұмыс істеуі үшін ============
-- Өзіңіздің consume_request функцияңыздың ЕҢ БАСЫНА (begin-нен кейін) мына жолдарды қосыңыз:
--
--   if exists (select 1 from public.banned_users where user_id = auth.uid()) then
--     return json_build_object('ok', false, 'banned', true, 'used', 0, 'limit', 0, 'premium', false);
--   end if;
