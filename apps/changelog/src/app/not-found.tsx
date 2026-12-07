import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap py-32 text-center">
      <p className="font-mono text-xs text-faint">404</p>
      <h1 className="mt-3 font-display text-5xl">Not part of the story (yet)</h1>
      <p className="mt-4 text-muted">This entry does not exist or has not been published.</p>
      <Link href="/" className="mt-8 inline-block text-amber hover:underline">
        Back to the journey
      </Link>
    </div>
  );
}
