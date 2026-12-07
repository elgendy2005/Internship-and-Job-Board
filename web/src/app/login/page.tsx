import { HOME_BY_ROLE } from '@ijb/shared';
import { AlertCircle, BadgeCheck, Building2, FlaskConical, GraduationCap, ShieldCheck, UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Logo } from '@/components/app/logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { signInWithTestAccount } from '@/features/auth/actions';
import { getActor, getProviders } from '@/lib/api/server';
import { TEST_EMAIL_DOMAIN } from '@/lib/env';
import { cn } from '@/lib/utils';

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

const ACCESS = [
  { icon: UserRound, title: 'Students', body: 'Any Google account can browse, apply and track applications.' },
  { icon: Building2, title: 'Recruiters', body: 'The Owner authorizes company email addresses. Sign in with that address.' },
  { icon: GraduationCap, title: 'Career Office', body: 'Administrators are assigned by the Owner, office by office.' },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; callbackUrl?: string }> }) {
  const sp = await searchParams;
  const actor = await getActor();
  if (actor) redirect(HOME_BY_ROLE[actor.role]);
  const [t, available] = await Promise.all([getTranslations('auth'), getProviders()]);
  const errorKey = sp.error ? (KNOWN_ERRORS.includes(sp.error) ? sp.error : 'default') : null;
  const callbackUrl = sp.callbackUrl?.startsWith('/') && !sp.callbackUrl.startsWith('//') ? sp.callbackUrl : '/dashboard';
  const googleHref = `/api/auth/signin/google?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="relative flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Home">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto w-full max-w-sm py-12 animate-in fade-in-0 slide-in-from-bottom-2 duration-500">
          <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{t('subtitle')}</p>

          {errorKey ? (
            <div role="alert" className="mt-6 flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive" data-testid="login-error">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{t(`errors.${errorKey}`)}</span>
            </div>
          ) : null}

          <div className="mt-8">
            {available.google ? (
              <a href={googleHref} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full gap-3 shadow-soft')} data-testid="google-sign-in">
                <GoogleGlyph /> {t('google')}
              </a>
            ) : (
              <>
                <Button variant="outline" size="lg" className="w-full gap-3" disabled>
                  <GoogleGlyph /> {t('google')}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">{t('notConfigured')}</p>
              </>
            )}
          </div>

          {available.testLogin ? (
            <details className="mt-8 rounded-2xl border border-dashed bg-card/60 p-4" open={!available.google}>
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
        <p className="text-xs text-muted-foreground">By continuing you agree that the platform stores your name, email and application data to operate the service.</p>
      </div>

      <div className="relative hidden overflow-hidden bg-[oklch(0.17_0.04_278)] text-white lg:block">
        <div aria-hidden className="absolute inset-0">
          <div className="absolute -top-32 -left-24 size-[520px] animate-aurora rounded-full bg-[oklch(0.55_0.24_277)] opacity-60 blur-[120px]" />
          <div className="absolute bottom-[-120px] right-[-80px] size-[480px] animate-aurora rounded-full bg-[oklch(0.62_0.22_320)] opacity-50 blur-[120px] [animation-delay:-7s]" />
          <div className="bg-grid absolute inset-0 opacity-[0.12] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        </div>
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs backdrop-blur">
            <BadgeCheck className="size-3.5" /> Career Office-approved internships
          </div>
          <div>
            <p className="max-w-md text-3xl font-semibold leading-tight tracking-tight text-balance">One sign-in. The right workspace for your role.</p>
            <ul className="mt-8 space-y-3">
              {ACCESS.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/12">
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-white/70">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 flex items-center gap-2 text-sm text-white/60">
              <ShieldCheck className="size-4" /> Nobody can pick a privileged role for themselves. The API checks roles on every request.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
