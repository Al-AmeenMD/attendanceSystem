export const OAUTH_COOKIE_NAME = 'hub_google_oauth_state';

export function resolvePublicOrigin(request: Request): string {
  const urlOrigin = new URL(request.url).origin;
  if (process.env.NODE_ENV === 'development') {
    return urlOrigin;
  }
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return urlOrigin;
}
