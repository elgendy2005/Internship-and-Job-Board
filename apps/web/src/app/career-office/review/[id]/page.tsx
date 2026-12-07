import { ReviewPage } from '@/features/review/review-page';

export default async function CareerOfficeReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReviewPage id={id} backHref="/career-office/pending" />;
}
