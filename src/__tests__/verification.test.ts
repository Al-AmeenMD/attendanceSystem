import { describe, expect, it } from 'vitest';
import {
  calculateDistanceMeters,
  classifyIpEntry,
  detectIpVersion,
  evaluateLocationGuard,
  extractClientIp,
  isAdminIpDrifted,
  matchesAllowedIps,
  normalizeIp,
  suggestIpv6SubnetCidr,
} from '@/lib/attendance/verification';

describe('Spoof-safe IP extraction & IPv4/IPv6 normalization', () => {
  it('never trusts forged leftmost X-Forwarded-For hop, picking rightmost proxy hop instead', () => {
    const headers = {
      'x-forwarded-for': '197.210.70.10, 102.89.33.14',
    };
    // Attacker injected 197.210.70.10 on the left; proxy appended real IP 102.89.33.14 on the right
    expect(extractClientIp(headers)).toBe('102.89.33.14');
  });

  it('prioritizes cf-connecting-ip and x-vercel-forwarded-for over generic x-forwarded-for', () => {
    expect(
      extractClientIp({
        'cf-connecting-ip': '2c0f:f5c0:100:2::abcd',
        'x-forwarded-for': '1.2.3.4, 5.6.7.8',
      })
    ).toBe('2c0f:f5c0:100:2::abcd');

    expect(
      extractClientIp({
        'x-vercel-forwarded-for': '197.210.65.12',
        'x-forwarded-for': '1.2.3.4, 5.6.7.8',
      })
    ).toBe('197.210.65.12');
  });

  it('normalizes IPv4-mapped IPv6 addresses and strips ports', () => {
    expect(normalizeIp('::ffff:197.210.10.5')).toBe('197.210.10.5');
    expect(normalizeIp('197.210.10.5:51422')).toBe('197.210.10.5');
    expect(normalizeIp('[2c0f:f5c0::1]:443')).toBe('2c0f:f5c0::1');
    expect(detectIpVersion('197.210.10.5')).toBe('ipv4');
    expect(detectIpVersion('2c0f:f5c0::1')).toBe('ipv6');
  });
});

describe('Dual-stack IPv4 & IPv6 CIDR matching and ISP drift detection', () => {
  it('matches exact IPv4, IPv4 CIDR, exact IPv6, and IPv6 /64 SLAAC subnet', () => {
    const allowed = ['197.210.64.0/24', '102.89.1.55', '2c0f:f5c0:100:2::/64'];

    expect(matchesAllowedIps('197.210.64.199', allowed)).toBe(true);
    expect(matchesAllowedIps('197.210.65.1', allowed)).toBe(false);
    expect(matchesAllowedIps('102.89.1.55', allowed)).toBe(true);
    // Different SLAAC device suffixes on the same /64 router Wi-Fi match
    expect(matchesAllowedIps('2c0f:f5c0:100:2:91ab:cd12:ef34:5678', allowed)).toBe(true);
    expect(matchesAllowedIps('2c0f:f5c0:100:3::1', allowed)).toBe(false);
  });

  it('suggests canonical /64 CIDR for IPv6 addresses and classifies entries', () => {
    expect(suggestIpv6SubnetCidr('2c0f:f5c0:0100:0002:aaaa:bbbb:cccc:dddd')).toBe(
      '2c0f:f5c0:100:2::/64'
    );
    expect(classifyIpEntry('197.210.1.0/24').valid).toBe(true);
    expect(classifyIpEntry('999.999.1.1').valid).toBe(false);
  });

  it('detects ISP IP rotation drift for the admin warning banner', () => {
    expect(
      isAdminIpDrifted('102.89.40.9', {
        wifi_check_enabled: true,
        allowed_ips: ['197.210.10.5'],
      })
    ).toBe(true);

    expect(
      isAdminIpDrifted('102.89.40.9', {
        wifi_check_enabled: false,
        allowed_ips: ['197.210.10.5'],
      })
    ).toBe(false);
  });
});

describe('Location Verification 4-State Truth Table (Strict AND)', () => {
  const hubLat = 6.5244;
  const hubLng = 3.3792;
  const baseSettings = {
    allowed_ips: ['197.210.10.5'],
    latitude: hubLat,
    longitude: hubLng,
    geofence_radius_meters: 100,
  };

  it('passes immediately when both Wi-Fi and GPS checks are OFF', () => {
    const res = evaluateLocationGuard(
      { ...baseSettings, wifi_check_enabled: false, gps_check_enabled: false },
      { clientIp: '8.8.8.8', gps: null }
    );
    expect(res.allowed).toBe(true);
    expect(res.errors).toHaveLength(0);
  });

  it('enforces Wi-Fi only when Wi-Fi is ON and GPS is OFF', () => {
    const passRes = evaluateLocationGuard(
      { ...baseSettings, wifi_check_enabled: true, gps_check_enabled: false },
      { clientIp: '197.210.10.5', gps: null }
    );
    expect(passRes.allowed).toBe(true);

    const failRes = evaluateLocationGuard(
      { ...baseSettings, wifi_check_enabled: true, gps_check_enabled: false },
      { clientIp: '102.89.1.1', gps: null }
    );
    expect(failRes.allowed).toBe(false);
  });

  it('enforces GPS geofence only when Wi-Fi is OFF and GPS is ON', () => {
    const insideRes = evaluateLocationGuard(
      { ...baseSettings, wifi_check_enabled: false, gps_check_enabled: true },
      { clientIp: '102.89.1.1', gps: { latitude: 6.5246, longitude: 3.3793, accuracyMeters: 20 } }
    );
    expect(insideRes.allowed).toBe(true);

    const outsideRes = evaluateLocationGuard(
      { ...baseSettings, wifi_check_enabled: false, gps_check_enabled: true },
      { clientIp: '197.210.10.5', gps: { latitude: 6.5300, longitude: 3.3850, accuracyMeters: 15 } }
    );
    expect(outsideRes.allowed).toBe(false);
    expect(calculateDistanceMeters(hubLat, hubLng, 6.53, 3.385)).toBeGreaterThan(500);
  });

  it('enforces STRICT AND when BOTH Wi-Fi and GPS are ON', () => {
    const settings = { ...baseSettings, wifi_check_enabled: true, gps_check_enabled: true };

    // Wi-Fi passes, GPS fails -> Denied
    expect(
      evaluateLocationGuard(settings, {
        clientIp: '197.210.10.5',
        gps: { latitude: 6.54, longitude: 3.39, accuracyMeters: 15 },
      }).allowed
    ).toBe(false);

    // Wi-Fi fails, GPS passes -> Denied
    expect(
      evaluateLocationGuard(settings, {
        clientIp: '102.89.1.1',
        gps: { latitude: 6.5245, longitude: 3.3792, accuracyMeters: 15 },
      }).allowed
    ).toBe(false);

    // Both pass -> Allowed
    expect(
      evaluateLocationGuard(settings, {
        clientIp: '197.210.10.5',
        gps: { latitude: 6.5245, longitude: 3.3792, accuracyMeters: 15 },
      }).allowed
    ).toBe(true);
  });
});
