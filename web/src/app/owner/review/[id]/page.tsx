import { ReviewPage } from '@/features/review/review-page';

export default async function OwnerReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReviewPage id={id} backHref="/owner/review" />;
}
