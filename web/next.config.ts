import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Local development: one .env at the repository root serves every project. The web app only
// reads the API location and public URLs from it; it never holds database or OAuth secrets.
const repoRoot = path.resolve(process.cwd(), '..');
loadEnvConfig(repoRoot, process.env.NODE_ENV !== 'production', console, true);
const apiOrigin = new URL(process.env.API_INTERNAL_URL || 'http://localhost:4000').origin;

const isDev = process.env.NODE_ENV !== 'production';
const changelogOrigin = (() => {
  try {
    return new URL(process.env.CHANGELOG_URL || 'http://localhost:3001').origin;
  } catch {
    return '';
  }
})();

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://lh3.googleusercontent.com ${changelogOrigin}`,
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]),
];

const config: NextConfig = {
  output: 'standalone',
  distDir: process.env.NEXT_DIST_DIR || '.next',
  outputFileTracingRoot: repoRoot,
  poweredByHeader: false,
  devIndicators: false,
  transpilePackages: ['@ijb/shared'],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'lh3.googleusercontent.com' }],
  },
  experimental: {
    serverActions: { bodySizeLimit: '20mb' },
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  /**
   * The browser talks to the API through this same-origin proxy: OAuth redirects and the
   * session cookie, media, CSV exports and the activity feed. Server code calls the API directly.
   */
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
