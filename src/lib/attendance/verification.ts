export type IpVersion = 'ipv4' | 'ipv6' | 'invalid';

export interface ClassifiedIpEntry {
  valid: boolean;
  raw: string;
  normalized: string;
  version: IpVersion;
  isCidr: boolean;
  prefixLength: number | null;
}

export interface LocationGuardSettings {
  wifi_check_enabled: boolean;
  allowed_ips: string[];
  gps_check_enabled: boolean;
  latitude: number | null;
  longitude: number | null;
  geofence_radius_meters: number;
}

export interface GpsPayload {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
}

export interface LocationGuardResult {
  allowed: boolean;
  errors: string[];
  wifiChecked: boolean;
  wifiPassed: boolean | null;
  gpsChecked: boolean;
  gpsPassed: boolean | null;
  distanceMeters: number | null;
}

type HeaderSource =
  | Headers
  | Record<string, string | string[] | undefined>;

function readHeader(headers: HeaderSource, name: string): string | null {
  const lower = name.toLowerCase();
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(lower) ?? (headers as Headers).get(name);
  }
  const record = headers as Record<string, string | string[] | undefined>;
  for (const key of Object.keys(record)) {
    if (key.toLowerCase() === lower) {
      const val = record[key];
      if (Array.isArray(val)) return val.join(', ');
      return val ?? null;
    }
  }
  return null;
}

export function parseIpv4ToBigInt(ip: string): bigint | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    result = (result << 8n) | BigInt(num);
  }
  return result;
}

export function parseIpv6ToBigInt(ip: string): bigint | null {
  let working = ip.trim().toLowerCase();
  if (!working.includes(':')) return null;

  // Strip zone index if present (e.g. fe80::1%eth0)
  const zoneIdx = working.indexOf('%');
  if (zoneIdx !== -1) {
    working = working.slice(0, zoneIdx);
  }

  // Handle embedded IPv4 tail (e.g. ::ffff:197.210.10.5)
  const lastColon = working.lastIndexOf(':');
  const tail = working.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseIpv4ToBigInt(tail);
    if (v4 === null) return null;
    const high = Number((v4 >> 16n) & 0xffffn).toString(16);
    const low = Number(v4 & 0xffffn).toString(16);
    working = `${working.slice(0, lastColon)}:${high}:${low}`;
  }

  const doubleColonParts = working.split('::');
  if (doubleColonParts.length > 2) return null;

  let hextets: string[] = [];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    hextets = [...left, ...Array(missing).fill('0'), ...right];
  } else {
    hextets = working.split(':');
    if (hextets.length !== 8) return null;
  }

  if (hextets.length !== 8) return null;

  let result = 0n;
  for (const group of hextets) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    result = (result << 16n) | BigInt(parseInt(group, 16));
  }
  return result;
}

/**
 * Normalizes raw IP strings, strips ports/zones, and converts IPv4-mapped IPv6
 * (e.g. ::ffff:197.210.10.5) into canonical IPv4 so dual-stack servers match cleanly.
 */
export function normalizeIp(rawIp: string | null | undefined): string | null {
  if (!rawIp) return null;
  let candidate = rawIp.trim().replace(/^["']|["']$/g, '');
  if (!candidate) return null;

  // Bracketed IPv6 with optional port: [2001:db8::1]:8443
  if (candidate.startsWith('[')) {
    const closeIdx = candidate.indexOf(']');
    if (closeIdx === -1) return null;
    candidate = candidate.slice(1, closeIdx);
  } else {
    // IPv4 with port: 197.210.10.5:41234 (exactly one colon)
    const firstColon = candidate.indexOf(':');
    const lastColon = candidate.lastIndexOf(':');
    if (firstColon !== -1 && firstColon === lastColon && candidate.includes('.')) {
      candidate = candidate.slice(0, firstColon);
    }
  }

  // Strip IPv6 zone ID
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx !== -1) {
    candidate = candidate.slice(0, zoneIdx);
  }

  const lower = candidate.toLowerCase();

  // Convert ::ffff:a.b.c.d -> a.b.c.d
  if (lower.startsWith('::ffff:')) {
    const v4Part = lower.slice('::ffff:'.length);
    if (parseIpv4ToBigInt(v4Part) !== null) {
      return v4Part;
    }
  }

  if (parseIpv4ToBigInt(lower) !== null) {
    return lower;
  }

  const v6BigInt = parseIpv6ToBigInt(lower);
  if (v6BigInt !== null) {
    // Check hex-encoded IPv4-mapped IPv6 (0:0:0:0:0:ffff:xxxx:xxxx)
    const ipv4MappedPrefix = 0xffffn << 32n;
    if ((v6BigInt >> 32n) === 0xffffn && (v6BigInt & ~0xffffffffffffn) === 0n && lower.startsWith('::ffff:')) {
      const v4 = v6BigInt & 0xffffffffn;
      return [
        Number((v4 >> 24n) & 0xffn),
        Number((v4 >> 16n) & 0xffn),
        Number((v4 >> 8n) & 0xffn),
        Number(v4 & 0xffn),
      ].join('.');
    }
    return lower;
  }

  return null;
}

export function detectIpVersion(ip: string | null | undefined): IpVersion {
  const normalized = normalizeIp(ip);
  if (!normalized) return 'invalid';
  if (parseIpv4ToBigInt(normalized) !== null) return 'ipv4';
  if (parseIpv6ToBigInt(normalized) !== null) return 'ipv6';
  return 'invalid';
}

/**
 * Spoof-safe client IP extraction.
 * NEVER trusts the leftmost X-Forwarded-For entry blindly (attackers can inject arbitrary left hops).
 * Priority:
 *   1. cf-connecting-ip (Cloudflare edge-verified)
 *   2. x-vercel-forwarded-for (rightmost Vercel edge hop)
 *   3. x-real-ip (trusted reverse proxy)
 *   4. Rightmost proxy-appended entry in x-forwarded-for (depth configurable via trustedProxyDepth)
 */
export function extractClientIp(
  headers: HeaderSource,
  options?: { trustedProxyDepth?: number }
): string | null {
  const cfIp = normalizeIp(readHeader(headers, 'cf-connecting-ip'));
  if (cfIp) return cfIp;

  const vercelForwarded = readHeader(headers, 'x-vercel-forwarded-for');
  if (vercelForwarded) {
    const hops = vercelForwarded
      .split(',')
      .map((s) => normalizeIp(s))
      .filter((s): s is string => Boolean(s));
    if (hops.length > 0) {
      return hops[hops.length - 1];
    }
  }

  const realIp = normalizeIp(readHeader(headers, 'x-real-ip'));
  if (realIp) return realIp;

  const xff = readHeader(headers, 'x-forwarded-for');
  if (xff) {
    const hops = xff
      .split(',')
      .map((s) => normalizeIp(s))
      .filter((s): s is string => Boolean(s));
    if (hops.length > 0) {
      const envDepth = Number(process.env.TRUSTED_PROXY_DEPTH || '1');
      const depth = Math.max(1, options?.trustedProxyDepth ?? (Number.isFinite(envDepth) ? envDepth : 1));
      const idx = Math.max(0, hops.length - depth);
      return hops[idx];
    }
  }

  return null;
}

export function classifyIpEntry(rawEntry: string): ClassifiedIpEntry {
  const trimmed = rawEntry.trim();
  if (!trimmed) {
    return { valid: false, raw: rawEntry, normalized: '', version: 'invalid', isCidr: false, prefixLength: null };
  }

  const slashParts = trimmed.split('/');
  if (slashParts.length > 2) {
    return { valid: false, raw: rawEntry, normalized: trimmed, version: 'invalid', isCidr: false, prefixLength: null };
  }

  const baseNormalized = normalizeIp(slashParts[0]);
  if (!baseNormalized) {
    return { valid: false, raw: rawEntry, normalized: trimmed, version: 'invalid', isCidr: false, prefixLength: null };
  }

  const version = detectIpVersion(baseNormalized);
  if (version === 'invalid') {
    return { valid: false, raw: rawEntry, normalized: trimmed, version: 'invalid', isCidr: false, prefixLength: null };
  }

  if (slashParts.length === 1) {
    return {
      valid: true,
      raw: rawEntry,
      normalized: baseNormalized,
      version,
      isCidr: false,
      prefixLength: null,
    };
  }

  const prefixStr = slashParts[1];
  if (!/^\d{1,3}$/.test(prefixStr)) {
    return { valid: false, raw: rawEntry, normalized: trimmed, version: 'invalid', isCidr: true, prefixLength: null };
  }

  const prefix = Number(prefixStr);
  const maxPrefix = version === 'ipv4' ? 32 : 128;
  if (prefix < 0 || prefix > maxPrefix) {
    return { valid: false, raw: rawEntry, normalized: trimmed, version: 'invalid', isCidr: true, prefixLength: null };
  }

  return {
    valid: true,
    raw: rawEntry,
    normalized: `${baseNormalized}/${prefix}`,
    version,
    isCidr: true,
    prefixLength: prefix,
  };
}

/**
 * For IPv6 dual-stack routers (Starlink, FiberOne, 5G CPEs), devices on the same Wi-Fi
 * rotate SLAAC privacy suffixes inside a shared /64 prefix. Returns the canonical /64 CIDR.
 */
export function suggestIpv6SubnetCidr(ip: string): string | null {
  const normalized = normalizeIp(ip);
  if (!normalized || detectIpVersion(normalized) !== 'ipv6') return null;
  const value = parseIpv6ToBigInt(normalized);
  if (value === null) return null;

  const h1 = ((value >> 112n) & 0xffffn).toString(16);
  const h2 = ((value >> 96n) & 0xffffn).toString(16);
  const h3 = ((value >> 80n) & 0xffffn).toString(16);
  const h4 = ((value >> 64n) & 0xffffn).toString(16);
  return `${h1}:${h2}:${h3}:${h4}::/64`;
}

function matchesSingleRule(clientBigInt: bigint, clientVersion: 'ipv4' | 'ipv6', entry: string): boolean {
  const classified = classifyIpEntry(entry);
  if (!classified.valid || classified.version !== clientVersion) return false;

  const totalBits = clientVersion === 'ipv4' ? 32n : 128n;
  const baseIp = classified.isCidr ? classified.normalized.split('/')[0] : classified.normalized;
  const ruleBigInt =
    clientVersion === 'ipv4' ? parseIpv4ToBigInt(baseIp) : parseIpv6ToBigInt(baseIp);
  if (ruleBigInt === null) return false;

  if (!classified.isCidr || classified.prefixLength === null) {
    return clientBigInt === ruleBigInt;
  }

  const prefix = BigInt(classified.prefixLength);
  if (prefix === 0n) return true;
  const shift = totalBits - prefix;
  return (clientBigInt >> shift) === (ruleBigInt >> shift);
}

export function matchesAllowedIps(clientIp: string | null | undefined, allowedIps: string[]): boolean {
  const normalized = normalizeIp(clientIp);
  if (!normalized || allowedIps.length === 0) return false;

  const version = detectIpVersion(normalized);
  if (version === 'invalid') return false;

  const clientBigInt =
    version === 'ipv4' ? parseIpv4ToBigInt(normalized) : parseIpv6ToBigInt(normalized);
  if (clientBigInt === null) return false;

  return allowedIps.some((entry) => matchesSingleRule(clientBigInt, version, entry));
}

/**
 * Returns true if Wi-Fi restriction is enabled and the Admin's current IP does not match allowed_ips,
 * alerting them on /admin when an ISP rotates the office router's public IPv4/IPv6.
 */
export function isAdminIpDrifted(
  clientIp: string | null | undefined,
  settings: Pick<LocationGuardSettings, 'wifi_check_enabled' | 'allowed_ips'>
): boolean {
  if (!settings.wifi_check_enabled) return false;
  if (!settings.allowed_ips || settings.allowed_ips.length === 0) return true;
  return !matchesAllowedIps(clientIp, settings.allowed_ips);
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth mean radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Evaluates the 4-state Location Verification Matrix:
 *   - Wi-Fi ON + GPS ON  -> Strict AND (both must pass)
 *   - Wi-Fi ON + GPS OFF -> Wi-Fi IP only
 *   - Wi-Fi OFF + GPS ON -> GPS Geofence only
 *   - Wi-Fi OFF + GPS OFF -> Unrestricted (passes immediately)
 */
export function evaluateLocationGuard(
  settings: LocationGuardSettings,
  context: {
    clientIp: string | null;
    gps?: GpsPayload | null;
  }
): LocationGuardResult {
  const errors: string[] = [];
  let wifiPassed: boolean | null = null;
  let gpsPassed: boolean | null = null;
  let distanceMeters: number | null = null;

  if (settings.wifi_check_enabled) {
    if (!settings.allowed_ips || settings.allowed_ips.length === 0) {
      wifiPassed = false;
      errors.push(
        'Office Wi-Fi verification is enabled, but no office IP addresses have been configured by an admin yet.'
      );
    } else if (!context.clientIp) {
      wifiPassed = false;
      errors.push('Unable to verify your network IP address. Please connect to the Office Wi-Fi and try again.');
    } else if (!matchesAllowedIps(context.clientIp, settings.allowed_ips)) {
      wifiPassed = false;
      const ver = detectIpVersion(context.clientIp).toUpperCase();
      errors.push(
        `You must be connected to the Office Wi-Fi. Your current network (${context.clientIp} · ${ver}) is not authorized.`
      );
    } else {
      wifiPassed = true;
    }
  }

  if (settings.gps_check_enabled) {
    if (settings.latitude === null || settings.longitude === null) {
      gpsPassed = false;
      errors.push(
        'GPS geofencing is enabled, but office coordinates have not been configured by an admin yet.'
      );
    } else if (
      !context.gps ||
      typeof context.gps.latitude !== 'number' ||
      typeof context.gps.longitude !== 'number' ||
      !Number.isFinite(context.gps.latitude) ||
      !Number.isFinite(context.gps.longitude)
    ) {
      gpsPassed = false;
      errors.push(
        'Location permission is required to check in. Please allow browser location access and try again.'
      );
    } else {
      const maxAcceptableAccuracy = Math.max(settings.geofence_radius_meters * 3, 350);
      if (
        typeof context.gps.accuracyMeters === 'number' &&
        context.gps.accuracyMeters > maxAcceptableAccuracy
      ) {
        gpsPassed = false;
        errors.push(
          `Your device GPS signal is too imprecise (±${Math.round(context.gps.accuracyMeters)}m). Please enable precise location or step near a window.`
        );
      } else {
        distanceMeters = Math.round(
          calculateDistanceMeters(
            context.gps.latitude,
            context.gps.longitude,
            settings.latitude,
            settings.longitude
          )
        );
        if (distanceMeters > settings.geofence_radius_meters) {
          gpsPassed = false;
          errors.push(
            `You appear to be ${distanceMeters}m away from the office (allowed radius: ${settings.geofence_radius_meters}m).`
          );
        } else {
          gpsPassed = true;
        }
      }
    }
  }

  const allowed =
    (!settings.wifi_check_enabled || wifiPassed === true) &&
    (!settings.gps_check_enabled || gpsPassed === true);

  return {
    allowed,
    errors,
    wifiChecked: settings.wifi_check_enabled,
    wifiPassed,
    gpsChecked: settings.gps_check_enabled,
    gpsPassed,
    distanceMeters,
  };
}
