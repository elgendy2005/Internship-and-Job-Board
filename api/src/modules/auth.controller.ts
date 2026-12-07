import { Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { notFound, validateGoogleClaims, validation, type AuthProviders, type GoogleClaims, type MeResponse } from '@ijb/shared';
import type { Request, Response } from 'express';
import * as oidc from 'openid-client';
import { z } from 'zod';
import { consumeRateLimit, RATE_LIMITS, signInWithIdentity, type SignInIdentity } from '@ijb/api/domain';
import { env, isGoogleConfigured, isTestAuthEnabled, TEST_EMAIL_DOMAIN } from '../config/env';
import { ZodBody } from '../http/docs';
import type { ApiRequest } from '../http/guards';
import {
  OAUTH_COOKIE,
  clearSessionCookie,
  oauthCookieOptions,
  openOAuthTransaction,
  safeCallbackPath,
  sealOAuthTransaction,
  setSessionCookie,
} from '../http/session';

export const GOOGLE_CALLBACK_PATH = '/api/auth/callback/google';
const redirectUri = () => `${env().WEB_URL}${GOOGLE_CALLBACK_PATH}`;

let googleConfig: Promise<oidc.Configuration> | null = null;
/** Google's OpenID configuration, discovered once and cached (retried after a failure). */
function google(): Promise<oidc.Configuration> {
  googleConfig ??= oidc.discovery(new URL('https://accounts.google.com'), env().AUTH_GOOGLE_ID, env().AUTH_GOOGLE_SECRET).catch((err) => {
    googleConfig = null;
    throw err;
  });
  return googleConfig;
}

type Resolved = { ok: true; userId: string; sv: number } | { ok: false; code: string };

/** Shared by Google and test sign-in: rate limit, then the trusted server-side identity and role rules. */
async function resolveIdentity(identity: SignInIdentity): Promise<Resolved> {
  try {
    await consumeRateLimit('signin', identity.providerAccountId, RATE_LIMITS.signIn);
  } catch {
    return { ok: false, code: 'RateLimited' };
  }
  const outcome = await signInWithIdentity(identity, { initialOwnerEmail: env().INITIAL_OWNER_EMAIL || null });
  return outcome.ok ? { ok: true, userId: outcome.userId, sv: outcome.sessionVersion } : { ok: false, code: outcome.code };
}

const testLoginSchema = z.object({
  email: z.string().trim().toLowerCase().max(120),
  name: z.string().trim().max(80).optional().default(''),
});

@ApiTags('auth')
@Controller()
export class AuthController {
  @Get('me')
  @ApiOperation({ summary: 'The signed-in user, reloaded from the database (null when signed out)' })
  me(@Req() req: ApiRequest): MeResponse {
    return { actor: req.actor ?? null };
  }

  @Get('auth/providers')
  @ApiOperation({ summary: 'Which sign-in methods this server offers' })
  providers(): AuthProviders {
    return { google: isGoogleConfigured(), testLogin: isTestAuthEnabled() };
  }

  @Get('auth/signin/google')
  @ApiOperation({ summary: 'Start Google sign-in (OpenID Connect with PKCE, state and nonce)' })
  async signInGoogle(@Query('callbackUrl') callbackUrl: unknown, @Res() res: Response): Promise<void> {
    if (!isGoogleConfigured()) return res.redirect(303, '/login?error=Configuration');
    let config: oidc.Configuration;
    try {
      config = await google();
    } catch {
      return res.redirect(303, '/login?error=Configuration');
    }
    const verifier = oidc.randomPKCECodeVerifier();
    const tx = { verifier, state: oidc.randomState(), nonce: oidc.randomNonce(), callbackPath: safeCallbackPath(callbackUrl) };
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: redirectUri(),
      scope: 'openid email profile',
      prompt: 'select_account',
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      state: tx.state,
      nonce: tx.nonce,
    });
    res.cookie(OAUTH_COOKIE, await sealOAuthTransaction(tx), oauthCookieOptions());
    res.redirect(303, url.href);
  }

  @Get('auth/callback/google')
  @ApiOperation({ summary: 'Google redirects here. Validates state, nonce, PKCE and the ID token, then sets the session cookie.' })
  async callbackGoogle(@Req() req: Request, @Res() res: Response): Promise<void> {
    const tx = await openOAuthTransaction((req.cookies as Record<string, string> | undefined)?.[OAUTH_COOKIE]);
    res.clearCookie(OAUTH_COOKIE, { ...oauthCookieOptions(), maxAge: undefined });
    if (!tx || !isGoogleConfigured()) return res.redirect(303, '/login?error=OAuthCallbackError');
    if (typeof req.query.error === 'string') return res.redirect(303, '/login?error=OAuthCallbackError');

    let claims: GoogleClaims;
    try {
      const config = await google();
      const current = new URL(req.originalUrl, env().WEB_URL); // what Google redirected the browser to
      const tokens = await oidc.authorizationCodeGrant(config, current, {
        pkceCodeVerifier: tx.verifier,
        expectedState: tx.state,
        expectedNonce: tx.nonce,
        idTokenExpected: true,
      });
      claims = (tokens.claims() ?? {}) as GoogleClaims;
    } catch {
      return res.redirect(303, '/login?error=InvalidToken');
    }

    const checked = validateGoogleClaims(claims, { clientId: env().AUTH_GOOGLE_ID });
    if (!checked.ok) return res.redirect(303, '/login?error=InvalidToken');
    const result = await resolveIdentity({ ...checked.identity, provider: 'google' });
    if (!result.ok) return res.redirect(303, `/login?error=${encodeURIComponent(result.code)}`);
    await setSessionCookie(res, result.userId, result.sv);
    res.redirect(303, tx.callbackPath);
  }

  @Post('auth/test-login')
  @HttpCode(200)
  @ZodBody(testLoginSchema, 'DEVELOPMENT / TEST ONLY. Absent (404) in production and unless ENABLE_TEST_AUTH=true.')
  @ApiOperation({ summary: 'Test sign-in with an @ijb.test address (development and automated tests only)' })
  async testLogin(@Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<{ ok: true }> {
    if (!isTestAuthEnabled()) throw notFound();
    const parsed = testLoginSchema.safeParse(body);
    if (!parsed.success || !parsed.data.email.endsWith(`@${TEST_EMAIL_DOMAIN}`)) {
      throw validation(`Test sign-in only accepts @${TEST_EMAIL_DOMAIN} addresses.`, { email: [`Use an @${TEST_EMAIL_DOMAIN} address.`] });
    }
    const { email, name } = parsed.data;
    const result = await resolveIdentity({
      provider: 'test-login',
      providerAccountId: `test:${email}`,
      email,
      emailVerified: true,
      name, // empty keeps the stored name
      image: null,
      hostedDomain: null,
    });
    if (!result.ok) throw validation('Test sign-in was rejected.', { email: [result.code] });
    await setSessionCookie(res, result.userId, result.sv);
    return { ok: true };
  }

  @Post('auth/signout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Clear the session cookie' })
  signOut(@Res({ passthrough: true }) res: Response): { ok: true } {
    clearSessionCookie(res);
    return { ok: true };
  }
}
