import { headers } from 'next/headers';
import QRCode from 'qrcode';
import { QrPosterClient } from '@/components/admin/QrPosterClient';
import { getOrSeedPrimaryLocation } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function AdminQrPage() {
  const location = await getOrSeedPrimaryLocation();
  const reqHeaders = await headers();

  const configuredBase = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '');
  const host = reqHeaders.get('x-forwarded-host') ?? reqHeaders.get('host') ?? 'localhost:3000';
  const proto = reqHeaders.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  const baseUrl =
    configuredBase && !configuredBase.includes('localhost')
      ? configuredBase
      : `${proto}://${host}`;

  const scanUrl = `${baseUrl}/scan?t=${encodeURIComponent(location.qr_token)}`;

  const qrSvg = await QRCode.toString(scanUrl, {
    type: 'svg',
    width: 300,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  const updatedAtLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: location.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(location.updated_at));

  return (
    <QrPosterClient
      hubName={location.name}
      scanUrl={scanUrl}
      qrSvg={qrSvg}
      tokenPrefix={location.qr_token.slice(0, 8)}
      updatedAtLabel={updatedAtLabel}
    />
  );
}
