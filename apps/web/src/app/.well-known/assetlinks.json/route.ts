import { NextResponse } from 'next/server';

const PACKAGE_NAME = 'com.escoladeballet.app';

/**
 * Endpoint oficial para Android App Links (/.well-known/assetlinks.json).
 * Configure ANDROID_APP_SHA256_CERT_FINGERPRINT com a assinatura SHA-256 do APK/Play Store.
 */
export async function GET() {
  const raw = (process.env.ANDROID_APP_SHA256_CERT_FINGERPRINT ?? '').trim();
  const fingerprints = raw
    ? raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const body =
    fingerprints.length > 0
      ? [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: PACKAGE_NAME,
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];

  return NextResponse.json(body, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
