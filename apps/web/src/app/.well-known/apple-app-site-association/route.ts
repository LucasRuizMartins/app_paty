import { NextResponse } from 'next/server';

const BUNDLE_ID = 'com.escoladeballet.app';

/**
 * Endpoint oficial para iOS Universal Links (/.well-known/apple-app-site-association).
 * Configure APPLE_TEAM_ID com o Team ID da conta Apple Developer.
 */
export async function GET() {
  const teamId = (process.env.APPLE_TEAM_ID ?? '').trim();
  const details = teamId
    ? [
        {
          appID: `${teamId}.${BUNDLE_ID}`,
          paths: ['/convite/*'],
        },
      ]
    : [];

  return NextResponse.json(
    {
      applinks: {
        apps: [],
        details,
      },
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600',
      },
    }
  );
}
