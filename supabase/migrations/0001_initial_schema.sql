-- ============================================================================
-- Office QR Attendance System - Initial Schema, Seed & Explicit RLS Policies
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Office / Hub Configuration
-- Designed as a locations table so scaling to multiple branches requires zero schema rewrite.
create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Main Tech Hub',
  slug text not null unique default 'main-hub',
  qr_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  timezone text not null default 'Africa/Lagos',
  work_start_time time not null default '09:00:00',
  grace_period_minutes integer not null default 15 check (grace_period_minutes >= 0 and grace_period_minutes <= 240),
  wifi_check_enabled boolean not null default false,
  allowed_ips text[] not null default '{}',
  gps_check_enabled boolean not null default false,
  latitude double precision,
  longitude double precision,
  geofence_radius_meters integer not null default 100 check (geofence_radius_meters >= 10 and geofence_radius_meters <= 10000),
  device_binding_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seed default primary office hub
insert into public.locations (name, slug)
values ('Main Tech Hub', 'main-hub')
on conflict (slug) do nothing;

-- 2. Staff Allowlist & Roles
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  email text not null unique check (email = lower(btrim(email))),
  full_name text not null,
  department text not null default 'General',
  role text not null default 'staff' check (role in ('staff', 'admin')),
  is_active boolean not null default true,
  bound_device_hash text,
  bound_device_at timestamptz,
  bound_device_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_staff_email on public.staff(email);
create index if not exists idx_staff_auth_user_id on public.staff(auth_user_id);

-- 3. Daily Attendance Logs (Strictly 1 shift per staff per local work_date)
create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete restrict,
  work_date date not null,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  arrival_status text not null check (arrival_status in ('on_time', 'late')),
  check_in_ip text,
  check_out_ip text,
  check_in_lat double precision,
  check_in_lng double precision,
  check_out_lat double precision,
  check_out_lng double precision,
  verification_snapshot jsonb not null default '{}'::jsonb,
  notes text,
  manually_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_staff_work_date unique (staff_id, work_date),
  constraint chk_checkout_after_checkin check (check_out_at is null or check_out_at >= check_in_at)
);

create index if not exists idx_attendance_work_date on public.attendance_logs(work_date desc);
create index if not exists idx_attendance_staff_date on public.attendance_logs(staff_id, work_date desc);
create index if not exists idx_attendance_open_shifts on public.attendance_logs(work_date) where check_out_at is null;

-- 4. Immutable Security & Admin Audit Trail
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_staff_id uuid references public.staff(id) on delete set null,
  actor_email text,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_locations_updated_at on public.locations;
create trigger trg_locations_updated_at
  before update on public.locations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_staff_updated_at on public.staff;
create trigger trg_staff_updated_at
  before update on public.staff
  for each row execute function public.set_updated_at();

drop trigger if exists trg_attendance_logs_updated_at on public.attendance_logs;
create trigger trg_attendance_logs_updated_at
  before update on public.attendance_logs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Explicit Row Level Security (RLS) Helper Functions (Non-Exposed Schema) & Policies
-- Helper functions live in a private schema so they are never exposed via PostgREST.
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

alter table public.locations enable row level security;
alter table public.staff enable row level security;
alter table public.attendance_logs enable row level security;
alter table public.audit_logs enable row level security;

create or replace function private.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select s.id
  from public.staff s
  where auth.uid() is not null
    and s.is_active = true
    and (
      s.auth_user_id = auth.uid()
      or s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  limit 1;
$$;

create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.staff s
    where auth.uid() is not null
      and s.is_active = true
      and s.role = 'admin'
      and (
        s.auth_user_id = auth.uid()
        or s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

revoke all on function private.current_staff_id() from public;
revoke all on function private.is_active_admin() from public;
grant execute on function private.current_staff_id() to authenticated, service_role;
grant execute on function private.is_active_admin() to authenticated, service_role;

-- locations policies: only active admins can directly read full settings (including qr_token & allowed_ips)
drop policy if exists "locations_select_admin" on public.locations;
create policy "locations_select_admin"
  on public.locations
  for select
  to authenticated
  using ((select private.is_active_admin()));

-- staff policies: staff can read their own profile; active admins can read all staff
drop policy if exists "staff_select_self_or_admin" on public.staff;
create policy "staff_select_self_or_admin"
  on public.staff
  for select
  to authenticated
  using (
    id = (select private.current_staff_id())
    or (select private.is_active_admin())
  );

-- attendance_logs policies: staff can read their own logs; active admins can read all logs.
-- Direct client INSERT/UPDATE/DELETE are intentionally disallowed so all punches pass server verification.
drop policy if exists "attendance_select_self_or_admin" on public.attendance_logs;
create policy "attendance_select_self_or_admin"
  on public.attendance_logs
  for select
  to authenticated
  using (
    staff_id = (select private.current_staff_id())
    or (select private.is_active_admin())
  );

-- audit_logs policies: active admins can read audit trail; append-only inserts happen server-side via service_role.
drop policy if exists "audit_select_admin" on public.audit_logs;
create policy "audit_select_admin"
  on public.audit_logs
  for select
  to authenticated
  using ((select private.is_active_admin()));
