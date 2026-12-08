-- Repair automatic student membership for new and existing Google accounts.
-- Run after migrations 001 and 003 in Supabase SQL Editor.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  default_class uuid;
begin
  insert into public.profiles(id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = coalesce(public.profiles.full_name, excluded.full_name),
      avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);

  select id into default_class
  from public.classes
  where class_name = 'XI TKJ 1' and is_active = true
  limit 1;

  if default_class is not null then
    insert into public.class_members(class_id, user_id, role, membership_status)
    values(default_class, new.id, 'student', 'pending')
    on conflict (class_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

-- Reattach trigger explicitly so the updated function is always used.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill any account created while the signup trigger was incomplete.
insert into public.class_members(class_id, user_id, role, membership_status)
select c.id, u.id, 'student', 'pending'
from public.classes c
cross join auth.users u
where c.class_name = 'XI TKJ 1'
  and c.is_active = true
  and not exists (
    select 1 from public.class_members m
    where m.class_id = c.id and m.user_id = u.id
  );

grant select on public.class_members to authenticated;
grant update on public.class_members to authenticated;
grant select on public.profiles to authenticated;

notify pgrst, 'reload schema';
