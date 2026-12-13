import type { Metadata } from "next";
import { STRINGS } from "@/lib/strings";
import { ReviewForm } from "./review-form";

// The link carries a private review pass: keep the page out of search engines and referrers.
export const metadata: Metadata = {
  title: STRINGS.review.title,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** "/r/[slug]#pass=…": the buyer's review page, opened from the SMS. Mobile-first. */
export default async function ReviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ReviewForm slug={slug} />;
}
