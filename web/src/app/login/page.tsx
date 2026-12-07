import { HOME_BY_ROLE } from '@ijb/shared';
import { AlertCircle, FlaskConical } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { providerAvailability } from '@/auth';
import { Logo } from '@/components/app/logo';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { signInWithGoogle, signInWithTestAccount } from '@/features/auth/actions';
import { TEST_EMAIL_DOMAIN } from '@/lib/env';
import { getActor } from '@/lib/session';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

const KNOWN_ERRORS = ['ACCOUNT_EXISTS', 'SUSPENDED', 'NOT_ALLOWED', 'InvalidToken', 'RateLimited', 'AccessDenied', 'OAuthCallbackError', 'Configuration', 'CredentialsSignin'];

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-[18px]">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06L5.84 9.9C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; callbackUrl?: string; code?: string }> }) {
  const sp = await searchParams;
  const actor = await getActor();
  if (actor) redirect(HOME_BY_ROLE[actor.role]);
  const t = await getTranslations('auth');
  const available = providerAvailability();
  const errorKey = sp.error ? (KNOWN_ERRORS.includes(sp.error) ? sp.error : 'default') : null;
  const callbackUrl = sp.callbackUrl?.startsWith('/') && !sp.callbackUrl.startsWith('//') ? sp.callbackUrl : '/dashboard';

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <Link href="/" aria-label="Home">
          <Logo />
        </Link>
        <div className="mx-auto w-full max-w-sm py-12">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('subtitle')}</p>

          {errorKey ? (
            <div role="alert" className="mt-6 flex gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="login-error">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{t(`errors.${errorKey}`)}</span>
            </div>
          ) : null}

          <form action={signInWithGoogle} className="mt-8">
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <Button type="submit" variant="outline" size="lg" className="w-full gap-3" disabled={!available.google}>
              <GoogleGlyph /> {t('google')}
            </Button>
            {!available.google ? <p className="mt-2 text-xs text-muted-foreground">{t('notConfigured')}</p> : null}
          </form>

          {available.testLogin ? (
            <details className="mt-8 rounded-lg border border-dashed p-4" open={!available.google}>
              <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <FlaskConical className="size-4 text-status-pending" /> {t('testLogin')}
              </summary>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Enabled only because <code>ENABLE_TEST_AUTH=true</code> outside production. Accepts <code>@{TEST_EMAIL_DOMAIN}</code> addresses only. Roles
                still come from the same trusted rules as Google sign-in.
              </p>
              <form action={signInWithTestAccount} className="mt-4 flex flex-col gap-3" data-testid="test-login-form">
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="test-email">Email</Label>
                  <Input id="test-email" name="email" type="email" required placeholder={`student@${TEST_EMAIL_DOMAIN}`} pattern={`.+@${TEST_EMAIL_DOMAIN.replaceAll('.', '[.]')}`} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="test-name">Display name</Label>
                  <Input id="test-name" name="name" placeholder="Test Student" maxLength={80} />
                </div>
                <Button type="submit" variant="secondary">
                  Sign in (test)
                </Button>
              </form>
            </details>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          By continuing you agree that the platform stores your name, email and application data to operate the service.
        </p>
      </div>
      <div className="relative hidden overflow-hidden border-s bg-foreground text-background lg:block">
        <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:22px_22px]" />
        <div className="relative flex h-full flex-col justify-end p-12">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-background/50">How access works</p>
          <ul className="mt-6 space-y-5 text-[15px] leading-relaxed text-background/85">
            <li>
              <span className="font-semibold text-background">Students</span>: any Google account can browse, apply and track applications.
            </li>
            <li>
              <span className="font-semibold text-background">Recruiters</span>: the Owner authorizes company email addresses. Sign in with that address.
            </li>
            <li>
              <span className="font-semibold text-background">Career Office</span>: administrators are assigned by the Owner, office by office.
            </li>
            <li className="text-background/60">Nobody can pick a privileged role for themselves. Roles are checked on the server on every request.</li>
          </ul>
        </div>
      </div>
    </main>
  );
}
