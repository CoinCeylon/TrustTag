"use client";

/** The seller's reviews. No edit or delete: the seller can only post one public reply per review. */
import { useState } from "react";
import type { Review } from "@trusttag/shared";
import { Stars } from "@/components/stars";
import { Button, Card, CardTitle, INPUT_CLASS, Notice } from "@/components/ui";
import { VerifiedTag } from "@/components/verified-tag";
import { errorMessage, listReviews, replyToReview } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";

const T = STRINGS.dashboard.reviews;
const POLL_MS = 5000;

/** Reviews card with reply boxes. */
export function ReviewReplies({ slug }: { slug: string }) {
  const reviews = useApi(() => listReviews(slug, { limit: 50 }), slug, POLL_MS);
  return (
    <Card>
      <CardTitle>{T.title}</CardTitle>
      <p className="mb-3 text-xs text-slate-500">{T.rule}</p>
      {reviews.error && !reviews.data ? (
        <Notice tone="error">{errorMessage(reviews.error)}</Notice>
      ) : null}
      {reviews.data && reviews.data.items.length === 0 ? (
        <p className="text-sm text-slate-500">{T.empty}</p>
      ) : null}
      <ul className="divide-y divide-slate-100">
        {reviews.data?.items.map((review) => (
          <ReviewRow
            key={review.id}
            slug={slug}
            review={review}
            onReplied={reviews.reload}
          />
        ))}
      </ul>
    </Card>
  );
}

function ReviewRow({
  slug,
  review,
  onReplied,
}: {
  slug: string;
  review: Review;
  onReplied: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await replyToReview(slug, review.id, text.trim());
      setText("");
      onReplied();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Stars value={review.rating} size="sm" />
        <VerifiedTag />
        <span className="text-xs text-slate-500">
          {formatDate(review.createdAt)}
        </span>
      </div>
      <p className="whitespace-pre-line text-sm">{review.text}</p>
      {review.sellerReply ? (
        <div className="rounded-lg bg-page px-3 py-2 text-sm">
          <p className="text-xs font-semibold text-slate-500">{T.yourReply}</p>
          <p className="whitespace-pre-line">{review.sellerReply}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea
            className={`${INPUT_CLASS} min-h-16`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={T.replyPlaceholder}
            aria-label={T.replyLabel}
            maxLength={1000}
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button
            variant="secondary"
            disabled={busy || text.trim().length === 0}
            onClick={() => void send()}
          >
            {T.replySubmit}
          </Button>
        </div>
      )}
    </li>
  );
}
