import { describe, expect, it } from 'vitest';
import { buildChromeIntentUrl, detectEmbeddedWebView } from '@/lib/attendance/webview';

describe('Embedded Camera / Social WebView Guard', () => {
  it('flags WhatsApp, Instagram, Google Lens (GSA), and Android wv WebViews', () => {
    expect(
      detectEmbeddedWebView(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36 WhatsApp/2.24'
      )
    ).toEqual({ isWebView: true, appName: 'WhatsApp', os: 'android' });

    expect(
      detectEmbeddedWebView(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/312.0.624136257 Mobile/15E148 Safari/604.1'
      )
    ).toEqual({ isWebView: true, appName: 'Google App / Google Lens', os: 'ios' });

    expect(
      detectEmbeddedWebView(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
      )
    ).toEqual({ isWebView: true, appName: 'iOS In-App Scanner', os: 'ios' });
  });

  it('allows full Chrome and Safari browsers on Android and iOS', () => {
    expect(
      detectEmbeddedWebView(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36'
      ).isWebView
    ).toBe(false);

    expect(
      detectEmbeddedWebView(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
      ).isWebView
    ).toBe(false);

    expect(
      detectEmbeddedWebView(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1'
      ).isWebView
    ).toBe(false);
  });

  it('builds a valid Android Chrome intent deep link preserving QR token query params', () => {
    expect(buildChromeIntentUrl('https://hub.example.com/scan?t=abc123')).toBe(
      'intent://hub.example.com/scan?t=abc123#Intent;scheme=https;package=com.android.chrome;end'
    );
  });
});
