"use client";

/** The seller's reviews. No edit or delete: the seller can post one public reply per review. */
import { useMemo, useState } from "react";
import type { Review, ReviewPage } from "@trusttag/shared";
import { ChainLink } from "@/components/chain-link";
import { Stars } from "@/components/stars";
import { Button, Card, CardTitle, INPUT_CLASS, Notice } from "@/components/ui";
import { VerifiedTag } from "@/components/verified-tag";
import { errorMessage, replyToReview } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import type { ApiState } from "@/lib/use-api";

const T = STRINGS.dashboard.reviews;

export type ReviewFilter = "all" | "unreplied" | "replied";

/** Reviews card with filter pills and toggleable reply boxes. */
export function ReviewReplies({
  slug,
  reviews,
  filter,
  onFilterChange,
  onReplied,
}: {
  slug: string;
  reviews: ApiState<ReviewPage>;
  filter: ReviewFilter;
  onFilterChange: (next: ReviewFilter) => void;
  onReplied: () => void;
}) {
  const items = reviews.data?.items ?? [];

  const counts = useMemo(
    () => ({
      all: items.length,
      unreplied: items.filter((r) => !r.sellerReply).length,
      replied: items.filter((r) => Boolean(r.sellerReply)).length,
    }),
    [items],
  );

  const filtered = useMemo(() => {
    if (filter === "unreplied") return items.filter((r) => !r.sellerReply);
    if (filter === "replied") return items.filter((r) => Boolean(r.sellerReply));
    return items;
  }, [items, filter]);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>{T.title}</CardTitle>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(["all", "unreplied", "replied"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onFilterChange(key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                filter === key
                  ? "bg-primary text-white"
                  : "bg-surface text-ink/70 hover:bg-primary-tint hover:text-primary"
              }`}
            >
              <span>{T.filters[key]}</span>
              <span
                className={`tabular-nums ${
                  filter === key ? "text-white/80" : "text-ink/50"
                }`}
              >
                {counts[key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="mb-4 rounded-lg bg-surface px-3 py-2 text-xs text-ink/70">
        {T.rule}
      </p>

      {reviews.error && !reviews.data ? (
        <Notice tone="error">{errorMessage(reviews.error)}</Notice>
      ) : null}

      {reviews.data && items.length === 0 ? (
        <p className="rounded-lg bg-surface p-4 text-sm text-ink/70">
          {T.empty}
        </p>
      ) : null}

      {reviews.data && items.length > 0 && filtered.length === 0 ? (
        <p className="rounded-lg bg-surface p-4 text-sm text-ink/70">
          {T.emptyFiltered}
        </p>
      ) : null}

      <ul className="divide-y divide-card-border">
        {filtered.map((review) => (
          <ReviewRow
            key={review.id}
            slug={slug}
            review={review}
            onReplied={onReplied}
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
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await replyToReview(slug, review.id, text.trim());
      setText("");
      setOpen(false);
      onReplied();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="space-y-2.5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Stars value={review.rating} size="sm" />
          <VerifiedTag />
          <span className="text-xs text-ink/60">
            {formatDate(review.createdAt)}
          </span>
        </div>
        <ChainLink chainRef={review.midnight} />
      </div>

      <p className="whitespace-pre-line text-sm text-ink/70">{review.text}</p>

      {review.sellerReply ? (
        <div className="ml-2 rounded-lg border-l-4 border-primary/30 bg-surface px-3 py-2 text-sm">
          <p className="text-xs font-semibold text-ink/70">{T.yourReply}</p>
          <p className="mt-0.5 whitespace-pre-line text-ink">
            {review.sellerReply}
          </p>
        </div>
      ) : open ? (
        <div className="space-y-2 rounded-xl border border-card-border bg-surface p-3">
          <textarea
            className={`${INPUT_CLASS} min-h-20 text-sm`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={T.replyPlaceholder}
            aria-label={T.replyLabel}
            maxLength={1000}
            autoFocus
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy || text.trim().length === 0}
              onClick={() => void send()}
            >
              {busy ? T.replySubmitting : T.replySubmit}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              {T.cancelReply}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            onClick={() => setOpen(true)}
          >
            {T.writeReply}
          </Button>
        </div>
      )}
    </li>
  );
}
