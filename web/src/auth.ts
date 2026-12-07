import 'server-only';
import { validateGoogleClaims, type GoogleClaims } from '@ijb/shared';
import { connectDb } from '@ijb/api/database';
import { consumeRateLimit, RATE_LIMITS, signInWithIdentity, type SignInIdentity } from '@ijb/api/domain';
import NextAuth, { CredentialsSignin, type NextAuthConfig } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { env, isTestAuthEnabled, TEST_EMAIL_DOMAIN } from '@/lib/env';

/**
 * Auth.js v5 configuration (IJB-5).
 *
 * - Google OAuth 2.0 / OpenID Connect is the only real sign-in provider.
 * - Session strategy: JWT that carries ONLY { uid, sv } (userId + sessionVersion).
 *   The user is reloaded from MongoDB on every request (see lib/session.ts).
 * - No database adapter and no automatic account linking: the signIn callback resolves
 *   the identity through @ijb/api/domain, which refuses an email owned by another identity.
 */

declare module 'next-auth' {
  interface User {
    sv?: number;
    notice?: string | null;
  }
  interface Session {
    sv?: number;
  }
}

type Resolved = { id: string; sv: number; notice: string | null };

async function resolve(identity: SignInIdentity): Promise<Resolved | string> {
  await connectDb();
  try {
    await consumeRateLimit('signin', identity.providerAccountId, RATE_LIMITS.signIn);
  } catch {
    return '/login?error=RateLimited';
  }
  const outcome = await signInWithIdentity(identity, { initialOwnerEmail: env.INITIAL_OWNER_EMAIL || null });
  if (!outcome.ok) return `/login?error=${outcome.code}`;
  return { id: outcome.userId, sv: outcome.sessionVersion, notice: outcome.notice };
}

const providers: NextAuthConfig['providers'] = [
  Google({
    clientId: env.AUTH_GOOGLE_ID,
    clientSecret: env.AUTH_GOOGLE_SECRET,
    checks: ['pkce', 'state', 'nonce'],
    authorization: { params: { scope: 'openid email profile', prompt: 'select_account' } },
  }),
];

class TestLoginRejected extends CredentialsSignin {
  override code = 'TestLoginRejected';
}

if (isTestAuthEnabled()) {
  // DEVELOPMENT / TEST ONLY. Never registered when NODE_ENV=production (see lib/env.ts).
  providers.push(
    Credentials({
      id: 'test-login',
      name: 'Test sign-in',
      credentials: { email: { label: 'Email', type: 'email' }, name: { label: 'Name', type: 'text' } },
      async authorize(credentials) {
        if (!isTestAuthEnabled()) return null;
        const email = String(credentials?.email ?? '').trim().toLowerCase();
        const name = String(credentials?.name ?? '').trim(); // empty keeps the stored name
        if (!email.endsWith(`@${TEST_EMAIL_DOMAIN}`) || email.length > 120) throw new TestLoginRejected();
        const result = await resolve({
          provider: 'test-login',
          providerAccountId: `test:${email}`,
          email,
          emailVerified: true,
          name: name.slice(0, 80),
          image: null,
          hostedDomain: null,
        });
        if (typeof result === 'string') throw new TestLoginRejected();
        return { id: result.id, sv: result.sv, notice: result.notice };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  secret: env.AUTH_SECRET,
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  pages: { signIn: '/login', error: '/login' },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === 'test-login') return true; // already resolved in authorize()
      if (account?.provider !== 'google' || !profile) return '/login?error=InvalidToken';

      const claims = validateGoogleClaims(profile as GoogleClaims, { clientId: env.AUTH_GOOGLE_ID });
      if (!claims.ok) return `/login?error=InvalidToken`;

      const result = await resolve({ ...claims.identity, provider: 'google' });
      if (typeof result === 'string') return result;
      // Auth.js hands this same object to the jwt callback below.
      user.id = result.id;
      user.sv = result.sv;
      user.notice = result.notice;
      return true;
    },
    async jwt({ token, user, trigger }) {
      if (trigger === 'signIn' || trigger === 'signUp') {
        // Replace Auth.js's default token (name/email/picture/sub) with the minimum we need.
        return { uid: user.id, sv: user.sv, notice: user.notice ?? null };
      }
      return { uid: token.uid, sv: token.sv, notice: null };
    },
    async session({ session, token }) {
      // Expose only the identifiers. Everything else is loaded server-side per request.
      return {
        expires: session.expires,
        user: { id: String(token.uid ?? '') },
        sv: typeof token.sv === 'number' ? token.sv : undefined,
      } as typeof session;
    },
  },
});

export const providerAvailability = () => ({
  google: Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET),
  testLogin: isTestAuthEnabled(),
});
