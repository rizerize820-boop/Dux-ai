-- Хабарламалар + админ-функциялар. Supabase → SQL Editor ішінде бір рет іске қосыңыз.

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade, -- null = барлығына
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.notification_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_id bigint not null references public.notifications(id) on delete cascade,
  primary key (user_id, notification_id)
);
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
-- Policy жоқ: кестеге тікелей қол жеткізу жабық, тек төмендегі функциялар арқылы.

create or replace function public.is_developer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select plan = 'developer' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.get_notifications() returns json
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', n.id, 'title', n.title, 'body', n.body, 'created_at', n.created_at,
      'is_read', exists (select 1 from public.notification_reads r where r.user_id = v_uid and r.notification_id = n.id)
    ) order by n.created_at desc)
    from (
      select * from public.notifications
      where user_id is null or user_id = v_uid
      order by created_at desc limit 50
    ) n
  ), '[]'::json);
end $$;

create or replace function public.mark_notification_read(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.notification_reads (user_id, notification_id)
  select auth.uid(), n.id from public.notifications n
  where n.id = p_id and (n.user_id is null or n.user_id = auth.uid())
  on conflict do nothing;
end $$;

-- Тек Developer: хабарлама жіберу (p_email null болса — барлығына)
create or replace function public.admin_send(p_title text, p_body text, p_email text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_target uuid;
begin
  if not public.is_developer() then raise exception 'forbidden'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'title is empty'; end if;
  if p_email is not null and trim(p_email) <> '' then
    select id into v_target from auth.users where lower(email) = lower(trim(p_email));
    if v_target is null then raise exception 'user not found: %', p_email; end if;
  end if;
  insert into public.notifications (user_id, title, body) values (v_target, trim(p_title), coalesce(p_body, ''));
end $$;

-- Тек Developer: Premium беру (p_days = 0 болса Free-ге қайтарады)
create or replace function public.admin_grant_premium(p_email text, p_days int) returns void
language plpgsql security definer set search_path = public as $$
declare v_target uuid;
begin
  if not public.is_developer() then raise exception 'forbidden'; end if;
  select id into v_target from auth.users where lower(email) = lower(trim(p_email));
  if v_target is null then raise exception 'user not found: %', p_email; end if;
  insert into public.profiles (id) values (v_target) on conflict do nothing;
  if coalesce(p_days, 0) <= 0 then
    update public.profiles set plan = 'free', premium_until = null where id = v_target and plan <> 'developer';
  else
    update public.profiles set plan = 'premium',
      premium_until = greatest(coalesce(premium_until, now()), now()) + make_interval(days => p_days)
    where id = v_target and plan <> 'developer';
  end if;
end $$;

revoke all on function public.admin_send(text, text, text) from public, anon;
revoke all on function public.admin_grant_premium(text, int) from public, anon;
revoke all on function public.get_notifications() from public, anon;
revoke all on function public.mark_notification_read(bigint) from public, anon;
grant execute on function public.admin_send(text, text, text) to authenticated;
grant execute on function public.admin_grant_premium(text, int) to authenticated;
grant execute on function public.get_notifications() to authenticated;
grant execute on function public.mark_notification_read(bigint) to authenticated;

notify pgrst, 'reload schema';
