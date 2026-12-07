import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Chapter } from '@/components/chapter';
import { getEntry } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEntry(slug);
  return e ? { title: e.title, description: e.summary } : { title: 'Not found' };
}

export default async function FeaturePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = await getEntry(slug);
  if (!entry) notFound();
  return (
    <div className="wrap max-w-[1040px] pt-12">
      <Link href={`/#chapter-${entry.slug}`} className="text-sm text-muted hover:text-paper">
        ← Back to the journey
      </Link>
      <div className="mt-6">
        <Chapter entry={entry} />
      </div>
    </div>
  );
}
