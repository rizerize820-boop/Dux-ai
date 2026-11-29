-- admin_list_users енді plan (free/premium/developer) және premium_until қайтарады.
-- Supabase -> SQL Editor ішінде іске қосыңыз.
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
             (select count(*) from public.reports r where r.user_id = u.id) as reports,
             case
               when p.plan = 'developer' then 'developer'
               when p.plan = 'premium' and (p.premium_until is null or p.premium_until > now()) then 'premium'
               else 'free'
             end as plan,
             case when p.plan = 'premium' then p.premium_until end as premium_until
      from auth.users u
      left join public.profiles p on p.id = u.id
      where p_query is null or p_query = ''
         or u.email ilike '%' || p_query || '%'
         or (u.raw_user_meta_data->>'name') ilike '%' || p_query || '%'
      order by u.created_at desc
      limit least(coalesce(p_limit, 50), 200)
    ) x
  );
end $$;

notify pgrst, 'reload schema';
