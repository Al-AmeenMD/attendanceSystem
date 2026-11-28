-- ============================================================================
-- 0002_weekly_schedule.sql
-- Adds per-day weekly_schedule (Mon-Thu 10-4, Fri 10-5, Sat 2-5, Sun Closed)
-- and flexible allow_off_day_checkins toggle to public.locations.
-- ============================================================================

alter table public.locations
  add column if not exists weekly_schedule jsonb not null default '{
    "mon": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "tue": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "wed": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "thu": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "fri": { "enabled": true,  "start_time": "10:00", "end_time": "17:00" },
    "sat": { "enabled": true,  "start_time": "14:00", "end_time": "17:00" },
    "sun": { "enabled": false, "start_time": "10:00", "end_time": "16:00" }
  }'::jsonb,
  add column if not exists allow_off_day_checkins boolean not null default false;

update public.locations
set
  work_start_time = '10:00:00',
  weekly_schedule = '{
    "mon": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "tue": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "wed": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "thu": { "enabled": true,  "start_time": "10:00", "end_time": "16:00" },
    "fri": { "enabled": true,  "start_time": "10:00", "end_time": "17:00" },
    "sat": { "enabled": true,  "start_time": "14:00", "end_time": "17:00" },
    "sun": { "enabled": false, "start_time": "10:00", "end_time": "16:00" }
  }'::jsonb
where slug = 'main-hub';

-- Recalculate any Saturday test check-in recorded before 2:15 PM WAT (13:15 UTC) to on_time
update public.attendance_logs
set arrival_status = 'on_time'
where extract(dow from work_date) = 6
  and (check_in_at at time zone 'Africa/Lagos')::time <= time '14:15:00'
  and manually_edited = false;
