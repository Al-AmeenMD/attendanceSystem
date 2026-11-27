import { describe, expect, it } from 'vitest';
import {
  evaluateDeviceBinding,
  generateSignedDeviceToken,
  verifySignedDeviceToken,
} from '@/lib/attendance/device';

describe('Anti-Buddy-Punching HMAC Device Binding', () => {
  const secret = 'test-super-secret-64-char-hmac-key-for-device-binding-verification';

  it('generates verifiable HMAC device cookies and rejects tampered tokens', () => {
    const { cookieValue, deviceHash } = generateSignedDeviceToken(secret);
    const verified = verifySignedDeviceToken(cookieValue, secret);
    expect(verified.valid).toBe(true);
    expect(verified.deviceHash).toBe(deviceHash);

    const tampered = `${cookieValue.slice(0, -2)}ff`;
    expect(verifySignedDeviceToken(tampered, secret).valid).toBe(false);
  });

  it('binds on first check-in, matches same device, and blocks different devices until reset', () => {
    // 1. Unbound staff member checks in -> mints & binds new device
    const first = evaluateDeviceBinding({
      enabled: true,
      staffBoundHash: null,
      cookieValue: null,
      secret,
    });
    expect(first.allowed).toBe(true);
    if (first.action !== 'BIND_NEW_DEVICE') throw new Error('Expected BIND_NEW_DEVICE');

    // 2. Subsequent scan from same phone/browser -> matches
    const second = evaluateDeviceBinding({
      enabled: true,
      staffBoundHash: first.newDeviceHash,
      cookieValue: first.newCookieValue,
      secret,
    });
    expect(second).toEqual({
      allowed: true,
      action: 'MATCHED',
      newCookieValue: null,
      newDeviceHash: null,
    });

    // 3. Coworker tries signing into their account from another phone -> blocked
    const otherDevice = generateSignedDeviceToken(secret);
    const blocked = evaluateDeviceBinding({
      enabled: true,
      staffBoundHash: first.newDeviceHash,
      cookieValue: otherDevice.cookieValue,
      secret,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.action).toBe('MISMATCH_BLOCKED');
  });
});
