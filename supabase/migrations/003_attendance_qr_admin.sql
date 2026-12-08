-- QR attendance and administration workflow.
-- Apply this migration in Supabase SQL Editor after migrations 001 and 002.

create table if not exists public.class_schedules (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  subject text not null,
  starts_at time not null,
  ends_at time not null,
  room text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

alter table public.class_schedules enable row level security;
create policy "schedules read active members"
on public.class_schedules for select to authenticated
using (public.is_active_class_member(class_id));
create policy "schedules manage class admins"
on public.class_schedules for all to authenticated
using (public.is_active_class_admin(class_id))
with check (public.is_active_class_admin(class_id));

grant select, insert, update, delete on public.class_schedules to authenticated;

-- Create a session and a one-time-secret QR token. Only the hash is persisted.
create or replace function public.create_attendance_session(
  target_class uuid,
  session_title text,
  duration_minutes integer default 60
)
returns table(session_id uuid, qr_token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_session uuid;
  raw_token text;
  session_end timestamptz;
begin
  if auth.uid() is null or not public.is_active_class_admin(target_class) then
    raise exception 'Tidak memiliki akses admin kelas';
  end if;
  if duration_minutes < 1 or duration_minutes > 180 then
    raise exception 'Durasi sesi harus 1 sampai 180 menit';
  end if;
  if length(trim(session_title)) not between 1 and 100 then
    raise exception 'Judul sesi wajib diisi (maksimal 100 karakter)';
  end if;
  raw_token := encode(extensions.gen_random_bytes(32), 'hex');
  session_end := now() + make_interval(mins => duration_minutes);
  insert into public.attendance_sessions(class_id, created_by, title, starts_at, ends_at, status)
  values(target_class, auth.uid(), trim(session_title), now(), session_end, 'active')
  returning id into new_session;
  insert into private.attendance_tokens(session_id, token_hash, expires_at)
  values(new_session, encode(extensions.digest(raw_token, 'sha256'), 'hex'), session_end);
  return query select new_session, raw_token, session_end;
end;
$$;

-- Students submit attendance only through this RPC. Duplicate scans are rejected.
create or replace function public.submit_qr_attendance(
  qr_token text,
  attendance_status text default 'present',
  attendance_note text default null,
  student_lat double precision default null,
  student_lon double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_row record;
  new_attendance uuid;
  school record;
  distance_m double precision;
begin
  if auth.uid() is null then raise exception 'Silakan login terlebih dahulu'; end if;
  if attendance_status not in ('present','permission','sick') then
    raise exception 'Status kehadiran tidak valid';
  end if;
  if attendance_status in ('permission','sick') and
     (attendance_note is null or length(trim(attendance_note)) not between 1 and 500) then
    raise exception 'Alasan izin/sakit wajib diisi (maksimal 500 karakter)';
  end if;

  select t.session_id, t.expires_at, s.class_id, s.status, s.ends_at
    into token_row
  from private.attendance_tokens t
  join public.attendance_sessions s on s.id = t.session_id
  where t.token_hash = encode(extensions.digest(qr_token, 'sha256'), 'hex')
  order by t.created_at desc limit 1;

  if token_row.session_id is null then raise exception 'QR tidak valid'; end if;
  if token_row.status <> 'active' or token_row.expires_at <= now() or token_row.ends_at <= now() then
    raise exception 'Sesi QR sudah berakhir';
  end if;
  if not public.is_active_class_member(token_row.class_id) then
    raise exception 'Keanggotaan kelas belum aktif';
  end if;
  if public.is_active_class_admin(token_row.class_id) then
    raise exception 'Akun admin tidak dapat melakukan scan sebagai siswa';
  end if;

  select latitude, longitude, radius_meters into school
  from public.school_settings order by updated_at desc limit 1;
  if school.latitude is not null and school.longitude is not null then
    if student_lat is null or student_lon is null then
      raise exception 'Lokasi perangkat diperlukan untuk absensi';
    end if;
    distance_m := 6371000 * 2 * asin(sqrt(
      power(sin(radians(student_lat - school.latitude) / 2), 2) +
      cos(radians(school.latitude)) * cos(radians(student_lat)) *
      power(sin(radians(student_lon - school.longitude) / 2), 2)
    ));
    if distance_m > school.radius_meters then
      raise exception 'Kamu berada di luar area sekolah';
    end if;
  end if;

  insert into public.attendances(session_id, user_id, class_id, status, description)
  values(token_row.session_id, auth.uid(), token_row.class_id, attendance_status, nullif(trim(attendance_note), ''))
  returning id into new_attendance;
  return new_attendance;
exception
  when unique_violation then
    raise exception 'Kamu sudah melakukan absensi pada sesi ini';
end;
$$;

create or replace function public.end_attendance_session(target_session uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.attendance_sessions s
  set status = 'ended'
  where s.id = target_session
    and public.is_active_class_admin(s.class_id)
    and s.status = 'active';
  if not found then raise exception 'Sesi tidak ditemukan atau tidak memiliki akses'; end if;
  return true;
end;
$$;

revoke all on function public.create_attendance_session(uuid,text,integer) from public;
revoke all on function public.submit_qr_attendance(text,text,text,double precision,double precision) from public;
revoke all on function public.end_attendance_session(uuid) from public;
grant execute on function public.create_attendance_session(uuid,text,integer) to authenticated;
grant execute on function public.submit_qr_attendance(text,text,text,double precision,double precision) to authenticated;
grant execute on function public.end_attendance_session(uuid) to authenticated;
grant select on public.class_schedules to authenticated;



-- Allow a class admin to see the basic identity of members in their own class.
drop policy if exists "profile read own or super" on public.profiles;
create policy "profile read own super or class admin"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or public.is_super_admin()
  or exists (
    select 1 from public.class_members m
    where m.user_id = profiles.id
      and public.is_active_class_admin(m.class_id)
  )
);

-- New Google signups automatically request membership in the initial class.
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
  on conflict (id) do nothing;

  select id into default_class from public.classes where class_name = 'XI TKJ 1' limit 1;
  if default_class is not null then
    insert into public.class_members(class_id, user_id, role, membership_status)
    values(default_class, new.id, 'student', 'pending')
    on conflict (class_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

-- Backfill the initial class membership for existing accounts that do not yet have one.
insert into public.class_members(class_id, user_id, role, membership_status)
select c.id, u.id, 'student', 'pending'
from public.classes c
cross join auth.users u
where c.class_name = 'XI TKJ 1'
  and not exists (
    select 1 from public.class_members m
    where m.class_id = c.id and m.user_id = u.id
  );

-- Ensure authenticated users can read active class options in the admin UI.
-- RLS still controls who may manage class records.
grant select on public.classes to authenticated;
grant insert, update, delete on public.classes to authenticated;
