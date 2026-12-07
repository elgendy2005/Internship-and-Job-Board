import { connectDb } from '@ijb/api/database';
import { getPublishedEntry } from '@ijb/api/domain';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Chapter } from '@/components/chapter';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  await connectDb();
  const e = await getPublishedEntry(slug);
  return e ? { title: e.title, description: e.summary } : { title: 'Not found' };
}

export default async function FeaturePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connectDb();
  const entry = await getPublishedEntry(slug);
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
