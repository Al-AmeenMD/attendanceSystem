import { describe, expect, it } from 'vitest';
import {
  evaluateArrivalStatus,
  getLocalWorkDate,
  getShiftState,
  localDateTimeToUtcIso,
} from '@/lib/attendance/time';

describe('Timezone, Arrival Grace Period & Shift Cooldown Logic', () => {
  it('computes local work_date accurately across midnight UTC in Africa/Lagos (UTC+1)', () => {
    // 2026-11-27T23:30:00Z is already 2026-11-28 00:30:00 in Africa/Lagos!
    const utcLateNight = new Date('2026-11-27T23:30:00.000Z');
    expect(getLocalWorkDate(utcLateNight, 'Africa/Lagos')).toBe('2026-11-28');
  });

  it('evaluates on_time vs late accurately around grace period boundary', () => {
    // 08:15:00 UTC = 09:15:00 Africa/Lagos (exact 15m grace cutoff for 09:00 start)
    expect(
      evaluateArrivalStatus(new Date('2026-11-27T08:15:00.000Z'), 'Africa/Lagos', '09:00:00', 15)
    ).toBe('on_time');

    // 08:15:01 UTC = 09:15:01 Africa/Lagos -> late
    expect(
      evaluateArrivalStatus(new Date('2026-11-27T08:15:01.000Z'), 'Africa/Lagos', '09:00:00', 15)
    ).toBe('late');
  });

  it('enforces the 5-minute accidental double-scan cooldown before allowing check-out', () => {
    const checkIn = '2026-11-27T08:00:00.000Z';

    expect(getShiftState(null, new Date(checkIn)).state).toBe('READY_TO_CHECK_IN');

    // 2 minutes after check-in -> cooldown active
    const twoMinsLater = new Date('2026-11-27T08:02:00.000Z');
    const cooldownState = getShiftState({ check_in_at: checkIn, check_out_at: null }, twoMinsLater);
    expect(cooldownState.state).toBe('CHECKED_IN_COOLDOWN');
    expect(cooldownState.cooldownRemainingSeconds).toBe(180);

    // 6 minutes after check-in -> ready to check out
    const sixMinsLater = new Date('2026-11-27T08:06:00.000Z');
    expect(getShiftState({ check_in_at: checkIn, check_out_at: null }, sixMinsLater).state).toBe(
      'READY_TO_CHECK_OUT'
    );

    // Already checked out -> completed
    expect(
      getShiftState(
        { check_in_at: checkIn, check_out_at: '2026-11-27T17:00:00.000Z' },
        sixMinsLater
      ).state
    ).toBe('SHIFT_COMPLETED');
  });

  it('converts hub local date + time into exact UTC ISO string for manual admin shift overrides', () => {
    // 17:30 in Africa/Lagos (UTC+1) = 16:30 UTC
    expect(localDateTimeToUtcIso('2026-11-27', '17:30', 'Africa/Lagos')).toBe(
      '2026-11-27T16:30:00.000Z'
    );
  });
});
