export interface WebViewDetection {
  isWebView: boolean;
  appName: string | null;
  os: 'ios' | 'android' | 'other';
}

const KNOWN_IN_APP_PATTERNS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /WhatsApp/i, name: 'WhatsApp' },
  { pattern: /Instagram/i, name: 'Instagram' },
  { pattern: /FBAN|FBAV|FB_IAB/i, name: 'Facebook / Messenger' },
  { pattern: /LinkedInApp/i, name: 'LinkedIn' },
  { pattern: /BytedanceWebview|TikTok|musical_ly/i, name: 'TikTok' },
  { pattern: /Snapchat/i, name: 'Snapchat' },
  { pattern: /MicroMessenger/i, name: 'WeChat' },
  { pattern: /\bLine\//i, name: 'LINE' },
  { pattern: /Twitter|TwitterAndroid/i, name: 'X (Twitter)' },
  { pattern: /\bGSA\//i, name: 'Google App / Google Lens' },
];

/**
 * Detects embedded in-app browsers / camera scanner WebViews where:
 *  1) Google OAuth blocks sign-in with `403 disallowed_useragent`, OR
 *  2) HttpOnly device cookies are sandboxed away from the user's primary Chrome/Safari browser.
 */
export function detectEmbeddedWebView(userAgent: string | null | undefined): WebViewDetection {
  if (!userAgent) {
    return { isWebView: false, appName: null, os: 'other' };
  }

  const ua = userAgent.trim();
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const os: 'ios' | 'android' | 'other' = isIos ? 'ios' : isAndroid ? 'android' : 'other';

  for (const entry of KNOWN_IN_APP_PATTERNS) {
    if (entry.pattern.test(ua)) {
      return { isWebView: true, appName: entry.name, os };
    }
  }

  // Android System WebView marker (e.g. "Android 14; Pixel 8 Build/...; wv)")
  if (isAndroid && (/\bwv\b|\; wv\)/i.test(ua) || (/Version\/\d+\.\d+/i.test(ua) && /Chrome\/\d+/i.test(ua) && !/SamsungBrowser|OPR|EdgA/i.test(ua)))) {
    return { isWebView: true, appName: 'Android In-App Scanner', os: 'android' };
  }

  // iOS embedded WKWebView / UIWebView:
  // Real iOS browsers either include "Safari/" (Mobile Safari, CriOS, FxiOS, EdgiOS) or explicit browser tokens.
  const isKnownIosBrowser = /CriOS\/|FxiOS\/|EdgiOS\/|OPiOS\/|Brave\//i.test(ua);
  if (isIos && /AppleWebKit/i.test(ua) && !/Safari\//i.test(ua) && !isKnownIosBrowser) {
    return { isWebView: true, appName: 'iOS In-App Scanner', os: 'ios' };
  }

  return { isWebView: false, appName: null, os };
}

/**
 * Generates an Android Chrome intent deep link so tapping "Open in Chrome" jumps out of
 * an embedded Android QR scanner or WhatsApp WebView directly into Chrome.
 */
export function buildChromeIntentUrl(fullUrl: string): string | null {
  try {
    const parsed = new URL(fullUrl);
    const scheme = parsed.protocol.replace(':', '');
    if (scheme !== 'http' && scheme !== 'https') return null;
    const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return null;
  }
}
