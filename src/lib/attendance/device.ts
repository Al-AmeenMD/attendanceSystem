import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const DEVICE_COOKIE_NAME = 'hub_device_token';
export const DEVICE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 365 days

export type DeviceEvaluationOutcome =
  | { allowed: true; action: 'DISABLED'; newCookieValue: null; newDeviceHash: null }
  | { allowed: true; action: 'MATCHED'; newCookieValue: null; newDeviceHash: null }
  | { allowed: true; action: 'BIND_NEW_DEVICE'; newCookieValue: string; newDeviceHash: string }
  | { allowed: false; action: 'MISMATCH_BLOCKED'; reason: string };

export function hashDeviceId(rawDeviceId: string): string {
  return createHash('sha256').update(rawDeviceId).digest('hex');
}

function signDeviceId(rawDeviceId: string, secret: string): string {
  return createHmac('sha256', secret).update(rawDeviceId).digest('hex');
}

export function generateSignedDeviceToken(secret: string): {
  cookieValue: string;
  deviceHash: string;
} {
  const rawDeviceId = randomBytes(32).toString('hex');
  const signature = signDeviceId(rawDeviceId, secret);
  return {
    cookieValue: `${rawDeviceId}.${signature}`,
    deviceHash: hashDeviceId(rawDeviceId),
  };
}

export function verifySignedDeviceToken(
  cookieValue: string | null | undefined,
  secret: string
): { valid: boolean; deviceHash: string | null } {
  if (!cookieValue || !secret) {
    return { valid: false, deviceHash: null };
  }

  const parts = cookieValue.split('.');
  if (parts.length !== 2) {
    return { valid: false, deviceHash: null };
  }

  const [rawDeviceId, providedSig] = parts;
  if (!/^[0-9a-f]{64}$/i.test(rawDeviceId) || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return { valid: false, deviceHash: null };
  }

  const expectedSig = signDeviceId(rawDeviceId, secret);
  const providedBuf = Buffer.from(providedSig, 'hex');
  const expectedBuf = Buffer.from(expectedSig, 'hex');

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, deviceHash: null };
  }

  return {
    valid: true,
    deviceHash: hashDeviceId(rawDeviceId),
  };
}

/**
 * Evaluates anti-buddy-punching device lock:
 *  - If disabled in settings: allows immediately.
 *  - If staff has no bound_device_hash yet: binds current cookie (if already valid) or mints a new one.
 *  - If staff has bound_device_hash: requires valid cookie with matching SHA-256 hash.
 */
export function evaluateDeviceBinding(params: {
  enabled: boolean;
  staffBoundHash: string | null;
  cookieValue: string | null | undefined;
  secret: string;
}): DeviceEvaluationOutcome {
  const { enabled, staffBoundHash, cookieValue, secret } = params;

  if (!enabled) {
    return { allowed: true, action: 'DISABLED', newCookieValue: null, newDeviceHash: null };
  }

  const verified = verifySignedDeviceToken(cookieValue, secret);

  if (!staffBoundHash) {
    if (verified.valid && verified.deviceHash && cookieValue) {
      return {
        allowed: true,
        action: 'BIND_NEW_DEVICE',
        newCookieValue: cookieValue,
        newDeviceHash: verified.deviceHash,
      };
    }
    const generated = generateSignedDeviceToken(secret);
    return {
      allowed: true,
      action: 'BIND_NEW_DEVICE',
      newCookieValue: generated.cookieValue,
      newDeviceHash: generated.deviceHash,
    };
  }

  if (verified.valid && verified.deviceHash === staffBoundHash) {
    return { allowed: true, action: 'MATCHED', newCookieValue: null, newDeviceHash: null };
  }

  return {
    allowed: false,
    action: 'MISMATCH_BLOCKED',
    reason:
      'Your account is bound to a different phone/browser. Please use your registered device, or ask an Admin to reset your Device Lock.',
  };
}
