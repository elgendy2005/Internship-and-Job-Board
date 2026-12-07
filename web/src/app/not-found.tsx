import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-sm text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">This page could not be found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        It may have been removed, it may not be published yet, or you may not have access to it.
      </p>
      <Link href="/" className={buttonVariants({ variant: 'outline' })}>
        Back to home
      </Link>
    </main>
  );
}
