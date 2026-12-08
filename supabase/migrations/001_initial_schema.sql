-- Absensi Kelas | SMKN 11 GARUT
-- Apply in Supabase SQL Editor. Review before production use.

create extension if not exists pgcrypto;
create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  profile_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.app_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role = 'super_admin'),
  created_at timestamptz not null default now(),
  unique(user_id, role)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  class_name text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'student' check (role in ('student','class_admin')),
  membership_status text not null default 'pending' check (membership_status in ('pending','active','rejected')),
  joined_at timestamptz not null default now(),
  unique(class_id, user_id)
);

create index class_members_user_idx on public.class_members(user_id);
create index class_members_class_idx on public.class_members(class_id);

create table public.school_settings (
  id uuid primary key default gen_random_uuid(),
  school_name text not null,
  latitude double precision,
  longitude double precision,
  radius_meters integer not null default 150 check (radius_meters between 20 and 1000),
  timezone text not null default 'Asia/Jakarta',
  updated_at timestamptz not null default now(),
  check ((latitude is null and longitude is null) or
         (latitude between -90 and 90 and longitude between -180 and 180))
);

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  created_by uuid not null references auth.users(id),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active','ended','expired')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at <= starts_at + interval '3 hours')
);

create index attendance_sessions_class_idx on public.attendance_sessions(class_id);

create table public.attendances (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id),
  user_id uuid not null references auth.users(id),
  class_id uuid not null references public.classes(id),
  status text not null check (status in ('present','permission','sick')),
  description text,
  scanned_at timestamptz not null default now(),
  unique(session_id, user_id),
  check (
    (status = 'present' and (description is null or length(trim(description)) <= 500))
    or
    (status in ('permission','sick') and description is not null
      and length(trim(description)) between 1 and 500)
  )
);

create index attendances_user_idx on public.attendances(user_id);
create index attendances_class_idx on public.attendances(class_id);
create index attendances_scanned_idx on public.attendances(scanned_at desc);

create table public.attendance_audit_logs (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendances(id),
  changed_by uuid not null references auth.users(id),
  old_status text not null,
  new_status text not null,
  reason text not null check (length(trim(reason)) between 1 and 500),
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- QR secrets never go through the public Data API.
create table private.attendance_tokens (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index private_attendance_tokens_session_idx
on private.attendance_tokens(session_id, expires_at desc);

-- Initial testing class.
insert into public.classes(class_name)
values ('XI TKJ 1')
on conflict (class_name) do nothing;

insert into public.school_settings(school_name, radius_meters, timezone)
select 'SMKN 11 GARUT', 150, 'Asia/Jakarta'
where not exists (select 1 from public.school_settings);

-- Create a profile automatically after signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Authorization helpers. SECURITY DEFINER avoids recursive RLS checks.
create or replace function public.is_super_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_roles r
    where r.user_id = (select auth.uid()) and r.role = 'super_admin'
  );
$$;

create or replace function public.is_active_class_admin(target_class uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_super_admin() or exists (
    select 1 from public.class_members m
    where m.user_id = (select auth.uid())
      and m.class_id = target_class
      and m.role = 'class_admin'
      and m.membership_status = 'active'
  );
$$;

create or replace function public.is_active_class_member(target_class uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_super_admin() or exists (
    select 1 from public.class_members m
    where m.user_id = (select auth.uid())
      and m.class_id = target_class
      and m.membership_status = 'active'
  );
$$;

revoke all on function public.is_super_admin() from public;
revoke all on function public.is_active_class_admin(uuid) from public;
revoke all on function public.is_active_class_member(uuid) from public;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_active_class_admin(uuid) to authenticated;
grant execute on function public.is_active_class_member(uuid) to authenticated;

-- Enable RLS on every public table.
alter table public.profiles enable row level security;
alter table public.app_roles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.school_settings enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendances enable row level security;
alter table public.attendance_audit_logs enable row level security;
alter table public.notifications enable row level security;

-- Profiles: users can read/update their own basic profile; admins can read class members via later policies.
create policy "profile read own or super"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_super_admin());

create policy "profile update own"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "profile insert own"
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

-- Roles are visible to their owner and super admin; only privileged server-side bootstrap can add super admin.
create policy "roles read own or super"
on public.app_roles for select to authenticated
using (user_id = (select auth.uid()) or public.is_super_admin());

-- Classes: visible to signed-in users; only super admin manages them.
create policy "classes read authenticated"
on public.classes for select to authenticated using (true);

create policy "classes manage super"
on public.classes for all to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

-- Membership: user reads own; class admins and super admins read their class.
create policy "membership read scoped"
on public.class_members for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_super_admin()
  or public.is_active_class_admin(class_id)
);

-- User may request student membership only; pending until an admin approves.
create policy "membership request own"
on public.class_members for insert to authenticated
with check (
  user_id = (select auth.uid())
  and role = 'student'
  and membership_status = 'pending'
);

create policy "membership manage admins"
on public.class_members for update to authenticated
using (public.is_super_admin() or public.is_active_class_admin(class_id))
with check (public.is_super_admin() or public.is_active_class_admin(class_id));

create policy "membership delete admins"
on public.class_members for delete to authenticated
using (public.is_super_admin() or public.is_active_class_admin(class_id));

-- School settings are readable; only super admin can modify.
create policy "school settings read"
on public.school_settings for select to authenticated using (true);

create policy "school settings manage super"
on public.school_settings for all to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

-- Sessions: class admins manage their own class; class members can see active sessions.
create policy "sessions read class"
on public.attendance_sessions for select to authenticated
using (public.is_active_class_member(class_id));

create policy "sessions create admins"
on public.attendance_sessions for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.is_active_class_admin(class_id)
);

create policy "sessions update admins"
on public.attendance_sessions for update to authenticated
using (public.is_active_class_admin(class_id))
with check (public.is_active_class_admin(class_id));

create policy "sessions delete admins"
on public.attendance_sessions for delete to authenticated
using (public.is_active_class_admin(class_id));

-- Attendance: student reads own; class admins read their class.
create policy "attendance read scoped"
on public.attendances for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_super_admin()
  or public.is_active_class_admin(class_id)
);

-- No direct client insert/update/delete policies for attendance.
-- Writes must go through validated server/database RPC added in the QR implementation stage.

create policy "audit read admins"
on public.attendance_audit_logs for select to authenticated
using (
  public.is_super_admin()
  or exists (
    select 1 from public.attendances a
    where a.id = attendance_id and public.is_active_class_admin(a.class_id)
  )
);

-- No direct audit writes; the correction RPC will insert logs atomically.

create policy "notifications read own"
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

create policy "notifications update own"
on public.notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- Private schema must not be exposed via Supabase Data API.
revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
