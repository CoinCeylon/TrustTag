"use client";

/** The trust page's reviews: "Verified Purchase", no buyer data, seller replies, no delete. */
import { useState } from "react";
import type { Review } from "@trusttag/shared";
import { ReviewAnchorSlot } from "@/components/anchor-slots";
import { ChainLink } from "@/components/chain-link";
import { Stars } from "@/components/stars";
import { Button, Notice } from "@/components/ui";
import { VerifiedTag } from "@/components/verified-tag";
import { errorMessage, listReviews } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.trust;

/** One review card. */
export function ReviewCard({
  review,
  sellerName,
}: {
  review: Review;
  sellerName: string;
}) {
  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Stars value={review.rating} size="sm" />
        <VerifiedTag />
        <span className="text-xs text-slate-500">
          {formatDate(review.createdAt)}
        </span>
      </div>
      <p className="whitespace-pre-line">{review.text}</p>
      <div className="flex flex-wrap items-center gap-3">
        <ChainLink chainRef={review.midnight} />
        <ChainLink chainRef={review.cardano} />
        <ReviewAnchorSlot review={review} />
      </div>
      {review.sellerReply ? (
        <div className="ml-3 border-l-4 border-primary/30 pl-3 text-sm">
          <p className="text-xs font-semibold text-slate-500">
            {T.sellerReply(sellerName)}
          </p>
          <p className="whitespace-pre-line">{review.sellerReply}</p>
        </div>
      ) : null}
    </li>
  );
}

/** First page from the server, then "Show more" pages from the browser. */
export function ReviewList({
  slug,
  sellerName,
  initial,
  initialCursor,
}: {
  slug: string;
  sellerName: string;
  initial: Review[];
  initialCursor: string | null;
}) {
  const [reviews, setReviews] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function more(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const page = await listReviews(slug, { cursor });
      setReviews((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (reviews.length === 0)
    return <p className="text-sm text-slate-500">{T.noReviews}</p>;
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {reviews.map((review) => (
          <ReviewCard key={review.id} review={review} sellerName={sellerName} />
        ))}
      </ul>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {cursor ? (
        <Button
          variant="secondary"
          className="mt-2 w-full"
          disabled={busy}
          onClick={() => void more()}
        >
          {T.more}
        </Button>
      ) : null}
    </>
  );
}
