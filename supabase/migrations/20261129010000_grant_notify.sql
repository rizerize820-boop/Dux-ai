-- admin_grant_premium енді пайдаланушыға хабарлама да жібереді (қолданбада + жүйелік push).
-- Supabase → SQL Editor ішінде іске қосыңыз.
create or replace function public.admin_grant_premium(p_email text, p_days int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_target uuid;
  v_until timestamptz;
begin
  if not public.is_developer() then raise exception 'forbidden'; end if;
  select id into v_target from auth.users where lower(email) = lower(trim(p_email));
  if v_target is null then raise exception 'user not found: %', p_email; end if;
  insert into public.profiles (id) values (v_target) on conflict do nothing;
  if coalesce(p_days, 0) <= 0 then
    update public.profiles set plan = 'free', premium_until = null where id = v_target and plan <> 'developer';
    insert into public.notifications (user_id, title, body)
      values (v_target, 'Premium', 'Ваш Premium отключён. / Premium өшірілді. / Premium was turned off.');
  else
    update public.profiles set plan = 'premium',
      premium_until = greatest(coalesce(premium_until, now()), now()) + make_interval(days => p_days)
    where id = v_target and plan <> 'developer'
    returning premium_until into v_until;
    if v_until is not null then
      insert into public.notifications (user_id, title, body)
        values (v_target, 'Premium активирован',
          'Вам выдан Premium на ' || p_days || ' дн. (до ' || to_char(v_until at time zone 'Asia/Almaty', 'DD.MM.YYYY') || '). / Sizge Premium берілді. / Premium activated.');
    end if;
  end if;
end $$;

grant execute on function public.admin_grant_premium(text, int) to authenticated;
notify pgrst, 'reload schema';
