-- Absensi Kelas: fix Data API privileges for authenticated dashboard users.
-- Run once in Supabase SQL Editor. RLS policies remain the authorization boundary.

-- Ensure the initial class exists and is active.
insert into public.classes (class_name, is_active)
values ('XI TKJ 1', true)
on conflict (class_name) do update set is_active = true;

-- The browser client needs table privileges in addition to passing RLS.
grant select on public.classes to authenticated;
grant insert, update, delete on public.classes to authenticated;

grant select on public.class_members to authenticated;
grant update, delete on public.class_members to authenticated;

grant select on public.profiles to authenticated;

grant select on public.attendance_sessions to authenticated;
grant select on public.attendances to authenticated;
grant select on public.school_settings to authenticated;
grant select on public.notifications to authenticated;
grant update on public.notifications to authenticated;
grant select on public.attendance_audit_logs to authenticated;

-- class_schedules is created by migration 003; its grant is intentionally
-- kept there so this migration also works before migration 003 is applied.
-- Sequence privileges are not needed for UUID-default primary keys.
