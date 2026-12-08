-- Grant Super Admin to the requested Google account.
-- Safe to run more than once; no client-side role escalation is permitted.
insert into public.app_roles (user_id, role)
select id, 'super_admin'
from auth.users
where lower(email) = lower('kikiparell131@gmail.com')
on conflict (user_id, role) do nothing;

-- Stop with a clear message if the account has not signed in to this Supabase project yet.
do $$
begin
  if not exists (
    select 1
    from public.app_roles r
    join auth.users u on u.id = r.user_id
    where lower(u.email) = lower('kikiparell131@gmail.com')
      and r.role = 'super_admin'
  ) then
    raise notice 'Super Admin belum ditambahkan: akun Google tersebut belum ditemukan di auth.users. Login sekali lalu jalankan SQL ini lagi.';
  end if;
end;
$$;
