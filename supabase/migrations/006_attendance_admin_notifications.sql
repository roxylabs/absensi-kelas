-- Attendance notifications for class admins and safe session deletion.
create or replace function public.notify_class_admins_on_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_name text;
  status_label text;
  session_title text;
begin
  select coalesce(nullif(trim(p.full_name), ''), p.email, 'Siswa')
    into student_name
  from public.profiles p where p.id = new.user_id;
  select s.title into session_title
  from public.attendance_sessions s where s.id = new.session_id;
  status_label := case new.status
    when 'present' then 'Hadir'
    when 'permission' then 'Izin'
    else 'Sakit'
  end;
  insert into public.notifications(user_id, title, message)
  select distinct m.user_id,
    'Absensi siswa berhasil',
    student_name || ' melakukan absensi: ' || status_label ||
      coalesce(' · ' || session_title, '')
  from public.class_members m
  where m.class_id = new.class_id
    and m.role = 'class_admin'
    and m.membership_status = 'active';
  insert into public.notifications(user_id, title, message)
  select r.user_id,
    'Absensi siswa berhasil',
    student_name || ' melakukan absensi: ' || status_label ||
      coalesce(' · ' || session_title, '')
  from public.app_roles r
  where r.role = 'super_admin'
    and not exists (
      select 1 from public.class_members m
      where m.class_id = new.class_id and m.user_id = r.user_id
        and m.role = 'class_admin' and m.membership_status = 'active'
    );
  return new;
end;
$$;

drop trigger if exists attendance_admin_notification on public.attendances;
create trigger attendance_admin_notification
after insert on public.attendances
for each row execute function public.notify_class_admins_on_attendance();

create or replace function public.delete_attendance_session(target_session uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_class uuid;
begin
  select s.class_id into target_class
  from public.attendance_sessions s
  where s.id = target_session
  for update;
  if target_class is null then
    raise exception 'Sesi tidak ditemukan';
  end if;
  if auth.uid() is null or not public.is_active_class_admin(target_class) then
    raise exception 'Tidak memiliki akses untuk menghapus sesi ini';
  end if;
  delete from public.attendance_audit_logs l
  using public.attendances a
  where l.attendance_id = a.id and a.session_id = target_session;
  delete from public.attendances where session_id = target_session;
  delete from public.attendance_sessions where id = target_session;
  return true;
end;
$$;

revoke all on function public.delete_attendance_session(uuid) from public;
grant execute on function public.delete_attendance_session(uuid) to authenticated;

grant select, update on public.notifications to authenticated;
notify pgrst, 'reload schema';
