export type StaffRole = 'staff' | 'admin';
export type ArrivalStatus = 'on_time' | 'late';
export type ShiftState =
  | 'READY_TO_CHECK_IN'
  | 'CHECKED_IN_COOLDOWN'
  | 'READY_TO_CHECK_OUT'
  | 'SHIFT_COMPLETED';

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DaySchedule {
  enabled: boolean;
  start_time: string; // HH:MM
  end_time: string; // HH:MM
}

export type WeeklySchedule = Record<DayKey, DaySchedule>;

export interface LocationRow {
  id: string;
  name: string;
  slug: string;
  qr_token: string;
  timezone: string;
  work_start_time: string; // HH:MM:SS (legacy fallback)
  weekly_schedule: WeeklySchedule;
  allow_off_day_checkins: boolean;
  grace_period_minutes: number;
  wifi_check_enabled: boolean;
  allowed_ips: string[];
  gps_check_enabled: boolean;
  latitude: number | null;
  longitude: number | null;
  geofence_radius_meters: number;
  device_binding_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface StaffRow {
  id: string;
  auth_user_id: string | null;
  email: string;
  full_name: string;
  department: string;
  role: StaffRole;
  is_active: boolean;
  bound_device_hash: string | null;
  bound_device_at: string | null;
  bound_device_label: string | null;
  created_at: string;
  updated_at: string;
}

export interface VerificationSnapshot {
  action?: 'check_in' | 'check_out';
  wifi_check_enabled?: boolean;
  wifi_passed?: boolean | null;
  gps_check_enabled?: boolean;
  gps_passed?: boolean | null;
  gps_distance_meters?: number | null;
  gps_accuracy_meters?: number | null;
  device_binding_enabled?: boolean;
  device_status?: string;
}

export interface AttendanceLogRow {
  id: string;
  staff_id: string;
  location_id: string;
  work_date: string; // YYYY-MM-DD
  check_in_at: string;
  check_out_at: string | null;
  arrival_status: ArrivalStatus;
  check_in_ip: string | null;
  check_out_ip: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  verification_snapshot: VerificationSnapshot;
  notes: string | null;
  manually_edited: boolean;
  created_at: string;
  updated_at: string;
}

export interface AttendanceWithStaff extends AttendanceLogRow {
  staff: Pick<StaffRow, 'id' | 'email' | 'full_name' | 'department' | 'role'> | null;
}

export interface AuditLogRow {
  id: string;
  actor_staff_id: string | null;
  actor_email: string | null;
  action: string;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}
