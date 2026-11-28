import type {
  ArrivalStatus,
  DayKey,
  DaySchedule,
  ShiftState,
  WeeklySchedule,
} from '@/types/database';

export const DEFAULT_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

export const DAY_ORDER: Array<{ key: DayKey; label: string; shortLabel: string }> = [
  { key: 'mon', label: 'Monday', shortLabel: 'Mon' },
  { key: 'tue', label: 'Tuesday', shortLabel: 'Tue' },
  { key: 'wed', label: 'Wednesday', shortLabel: 'Wed' },
  { key: 'thu', label: 'Thursday', shortLabel: 'Thu' },
  { key: 'fri', label: 'Friday', shortLabel: 'Fri' },
  { key: 'sat', label: 'Saturday', shortLabel: 'Sat' },
  { key: 'sun', label: 'Sunday', shortLabel: 'Sun' },
];

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = {
  mon: { enabled: true, start_time: '10:00', end_time: '16:00' },
  tue: { enabled: true, start_time: '10:00', end_time: '16:00' },
  wed: { enabled: true, start_time: '10:00', end_time: '16:00' },
  thu: { enabled: true, start_time: '10:00', end_time: '16:00' },
  fri: { enabled: true, start_time: '10:00', end_time: '17:00' },
  sat: { enabled: true, start_time: '14:00', end_time: '17:00' },
  sun: { enabled: false, start_time: '10:00', end_time: '16:00' },
};

export interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  workDate: string; // YYYY-MM-DD
}

export function getLocalDateTimeParts(date: Date, timezone: string): LocalDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup[part.type] = part.value;
    }
  }

  const year = Number(lookup.year);
  const month = Number(lookup.month);
  const day = Number(lookup.day);
  const hour = Number(lookup.hour === '24' ? '0' : lookup.hour);
  const minute = Number(lookup.minute);
  const second = Number(lookup.second);

  const workDate = `${lookup.year}-${lookup.month}-${lookup.day}`;
  return { year, month, day, hour, minute, second, workDate };
}

export function getLocalWorkDate(date: Date, timezone: string): string {
  return getLocalDateTimeParts(date, timezone).workDate;
}

export function getLocalDayKey(date: Date, timezone: string): DayKey {
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
  })
    .format(date)
    .toLowerCase()
    .slice(0, 3);

  if (
    short === 'mon' ||
    short === 'tue' ||
    short === 'wed' ||
    short === 'thu' ||
    short === 'fri' ||
    short === 'sat' ||
    short === 'sun'
  ) {
    return short;
  }
  return 'mon';
}

export function normalizeWeeklySchedule(
  raw: Partial<WeeklySchedule> | null | undefined,
  fallbackStartTime = '10:00'
): WeeklySchedule {
  const cleanFallback = fallbackStartTime.slice(0, 5);
  const result = {} as WeeklySchedule;

  for (const { key } of DAY_ORDER) {
    const def = DEFAULT_WEEKLY_SCHEDULE[key];
    const entry = raw?.[key];
    result[key] = {
      enabled: typeof entry?.enabled === 'boolean' ? entry.enabled : def.enabled,
      start_time:
        typeof entry?.start_time === 'string' && /^\d{2}:\d{2}/.test(entry.start_time)
          ? entry.start_time.slice(0, 5)
          : def.start_time || cleanFallback,
      end_time:
        typeof entry?.end_time === 'string' && /^\d{2}:\d{2}/.test(entry.end_time)
          ? entry.end_time.slice(0, 5)
          : def.end_time,
    };
  }

  return result;
}

export interface ResolvedDaySchedule extends DaySchedule {
  dayKey: DayKey;
  dayLabel: string;
}

export function resolveDaySchedule(
  date: Date,
  timezone: string,
  weeklySchedule?: Partial<WeeklySchedule> | null,
  fallbackStartTime = '10:00'
): ResolvedDaySchedule {
  const dayKey = getLocalDayKey(date, timezone);
  const normalized = normalizeWeeklySchedule(weeklySchedule, fallbackStartTime);
  const meta = DAY_ORDER.find((d) => d.key === dayKey)!;

  return {
    dayKey,
    dayLabel: meta.label,
    ...normalized[dayKey],
  };
}

export function format24hTo12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.slice(0, 5).split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function parseWorkStartTimeSeconds(workStartTime: string): number {
  const segments = workStartTime.trim().split(':').map(Number);
  const hours = segments[0] ?? 10;
  const minutes = segments[1] ?? 0;
  const seconds = segments[2] ?? 0;
  return hours * 3600 + minutes * 60 + seconds;
}

export function evaluateArrivalStatus(
  checkInDate: Date,
  timezone: string,
  workStartTime: string,
  gracePeriodMinutes: number
): ArrivalStatus {
  const local = getLocalDateTimeParts(checkInDate, timezone);
  const arrivalSeconds = local.hour * 3600 + local.minute * 60 + local.second;
  const cutoffSeconds =
    parseWorkStartTimeSeconds(workStartTime) + Math.max(0, gracePeriodMinutes) * 60;

  return arrivalSeconds <= cutoffSeconds ? 'on_time' : 'late';
}

export function getShiftState(
  todayLog: { check_in_at: string; check_out_at: string | null } | null,
  now: Date = new Date(),
  cooldownMs: number = DEFAULT_COOLDOWN_MS
): {
  state: ShiftState;
  cooldownRemainingSeconds: number;
} {
  if (!todayLog) {
    return { state: 'READY_TO_CHECK_IN', cooldownRemainingSeconds: 0 };
  }

  if (todayLog.check_out_at) {
    return { state: 'SHIFT_COMPLETED', cooldownRemainingSeconds: 0 };
  }

  const checkInMs = new Date(todayLog.check_in_at).getTime();
  const elapsedMs = now.getTime() - checkInMs;

  if (elapsedMs < cooldownMs) {
    const remaining = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
    return { state: 'CHECKED_IN_COOLDOWN', cooldownRemainingSeconds: remaining };
  }

  return { state: 'READY_TO_CHECK_OUT', cooldownRemainingSeconds: 0 };
}

export function localDateTimeToUtcIso(
  workDate: string,
  localTime: string,
  timezone: string
): string {
  const [year, month, day] = workDate.split('-').map(Number);
  const timeParts = localTime.split(':').map(Number);
  const hour = timeParts[0] ?? 0;
  const minute = timeParts[1] ?? 0;
  const second = timeParts[2] ?? 0;

  const utcGuessMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const guessDate = new Date(utcGuessMs);
  const actualParts = getLocalDateTimeParts(guessDate, timezone);
  const representedAsUtcMs = Date.UTC(
    actualParts.year,
    actualParts.month - 1,
    actualParts.day,
    actualParts.hour,
    actualParts.minute,
    actualParts.second
  );

  const offsetMs = representedAsUtcMs - utcGuessMs;
  return new Date(utcGuessMs - offsetMs).toISOString();
}

export function formatTimeInTimezone(
  isoString: string | null | undefined,
  timezone: string
): string {
  if (!isoString) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(isoString));
}

export function formatTimeInputValue(
  isoString: string | null | undefined,
  timezone: string
): string {
  if (!isoString) return '';
  const parts = getLocalDateTimeParts(new Date(isoString), timezone);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDuration(
  checkInIso: string,
  checkOutIso: string | null | undefined
): string {
  if (!checkOutIso) return 'In progress';
  const diffMs = new Date(checkOutIso).getTime() - new Date(checkInIso).getTime();
  if (diffMs <= 0) return '0m';
  const totalMinutes = Math.round(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}
