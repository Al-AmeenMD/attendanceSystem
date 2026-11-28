import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEEKLY_SCHEDULE,
  evaluateArrivalStatus,
  getLocalWorkDate,
  getShiftState,
  localDateTimeToUtcIso,
  resolveDaySchedule,
} from '@/lib/attendance/time';

describe('Timezone, Weekly Schedule, Arrival Grace Period & Shift Cooldown Logic', () => {
  it('computes local work_date accurately across midnight UTC in Africa/Lagos (UTC+1)', () => {
    const utcLateNight = new Date('2026-11-27T23:30:00.000Z');
    expect(getLocalWorkDate(utcLateNight, 'Africa/Lagos')).toBe('2026-11-28');
  });

  it('resolves Mon-Thu (10:00-16:00), Fri (10:00-17:00), Sat (14:00-17:00), and Sun (Closed)', () => {
    // 2026-11-26 is Thursday
    const thu = resolveDaySchedule(
      new Date('2026-11-26T09:00:00.000Z'),
      'Africa/Lagos',
      DEFAULT_WEEKLY_SCHEDULE
    );
    expect(thu).toMatchObject({ dayKey: 'thu', enabled: true, start_time: '10:00', end_time: '16:00' });

    // 2026-11-27 is Friday (program day -> closes 17:00)
    const fri = resolveDaySchedule(
      new Date('2026-11-27T09:00:00.000Z'),
      'Africa/Lagos',
      DEFAULT_WEEKLY_SCHEDULE
    );
    expect(fri).toMatchObject({ dayKey: 'fri', enabled: true, start_time: '10:00', end_time: '17:00' });

    // 2026-11-28 is Saturday (14:00 - 17:00)
    const satNoonWat = new Date('2026-11-28T12:00:00.000Z'); // 13:00 WAT
    const sat = resolveDaySchedule(satNoonWat, 'Africa/Lagos', DEFAULT_WEEKLY_SCHEDULE);
    expect(sat).toMatchObject({ dayKey: 'sat', enabled: true, start_time: '14:00', end_time: '17:00' });
    expect(evaluateArrivalStatus(satNoonWat, 'Africa/Lagos', sat.start_time, 15)).toBe('on_time');

    // 2026-11-29 is Sunday (Closed)
    const sun = resolveDaySchedule(
      new Date('2026-11-29T10:00:00.000Z'),
      'Africa/Lagos',
      DEFAULT_WEEKLY_SCHEDULE
    );
    expect(sun).toMatchObject({ dayKey: 'sun', enabled: false });
  });

  it('evaluates on_time vs late accurately around grace period boundary', () => {
    // 09:15:00 UTC = 10:15:00 Africa/Lagos (exact 15m grace cutoff for 10:00 start)
    expect(
      evaluateArrivalStatus(new Date('2026-11-27T09:15:00.000Z'), 'Africa/Lagos', '10:00', 15)
    ).toBe('on_time');

    // 09:15:01 UTC = 10:15:01 Africa/Lagos -> late
    expect(
      evaluateArrivalStatus(new Date('2026-11-27T09:15:01.000Z'), 'Africa/Lagos', '10:00', 15)
    ).toBe('late');
  });

  it('enforces the 5-minute accidental double-scan cooldown before allowing check-out', () => {
    const checkIn = '2026-11-27T09:00:00.000Z';
    expect(getShiftState(null, new Date(checkIn)).state).toBe('READY_TO_CHECK_IN');

    const twoMinsLater = new Date('2026-11-27T09:02:00.000Z');
    const cooldownState = getShiftState({ check_in_at: checkIn, check_out_at: null }, twoMinsLater);
    expect(cooldownState.state).toBe('CHECKED_IN_COOLDOWN');
    expect(cooldownState.cooldownRemainingSeconds).toBe(180);

    const sixMinsLater = new Date('2026-11-27T09:06:00.000Z');
    expect(getShiftState({ check_in_at: checkIn, check_out_at: null }, sixMinsLater).state).toBe(
      'READY_TO_CHECK_OUT'
    );

    expect(
      getShiftState(
        { check_in_at: checkIn, check_out_at: '2026-11-27T16:00:00.000Z' },
        sixMinsLater
      ).state
    ).toBe('SHIFT_COMPLETED');
  });

  it('converts hub local date + time into exact UTC ISO string for manual admin shift overrides', () => {
    expect(localDateTimeToUtcIso('2026-11-27', '17:30', 'Africa/Lagos')).toBe(
      '2026-11-27T16:30:00.000Z'
    );
  });
});
