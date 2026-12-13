"use client";

/**
 * The buyer's review form. Reads the review pass from the `#pass=` part of the link (which the
 * browser never sends when loading the page) and hands it only to submitReview, which proves the
 * purchase on Midnight (Decision 004: through our server, used once, never stored). Then the text
 * is saved with POST /reviews. The pass is never logged, stored or shown.
 */
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  LIMITS,
  TrustTagError,
  hashReview,
  parseReviewLink,
  sellerKeyFromSlug,
  type Hex32,
  type Review,
  type SubmitReviewResult,
  type SubmitStage,
} from "@trusttag/shared";
import { submitReview } from "@trusttag/midnight-client/browser";
import { ProofStep } from "@/components/proof-step";
import { Stars } from "@/components/stars";
import { Button, Card, Field, INPUT_CLASS, Notice } from "@/components/ui";
import { VerifiedTag } from "@/components/verified-tag";
import { createReview, errorMessage, getSeller } from "@/lib/api";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.review;

type Accepted = Extract<SubmitReviewResult, { status: "accepted" }>;

/** The whole review page for one seller. */
export function ReviewForm({ slug }: { slug: string }) {
  const [secret, setSecret] = useState<Hex32 | null | undefined>(undefined);
  const [sellerName, setSellerName] = useState<string | null>(null);
  const [sellerError, setSellerError] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [stage, setStage] = useState<SubmitStage | null>(null);
  const [result, setResult] = useState<SubmitReviewResult | null>(null);
  const [saved, setSaved] = useState<Review | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Read the pass from the fragment, in the browser only (again if only the fragment changes).
  useEffect(() => {
    function readPass(): void {
      const link = parseReviewLink(window.location.href);
      setSecret(link && link.sellerSlug === slug ? link.secret : null);
    }
    readPass();
    window.addEventListener("hashchange", readPass);
    return () => window.removeEventListener("hashchange", readPass);
  }, [slug]);

  useEffect(() => {
    getSeller(slug)
      .then((seller) => setSellerName(seller.name))
      .catch((err: unknown) =>
        setSellerError(
          err instanceof TrustTagError && err.code === "SELLER_NOT_FOUND"
            ? T.sellerMissing
            : errorMessage(err),
        ),
      );
  }, [slug]);

  async function save(accepted: Accepted): Promise<void> {
    setSaveError(null);
    try {
      setSaved(
        await createReview({
          sellerSlug: slug,
          rating,
          text: text.trim(),
          nullifier: accepted.nullifier,
          midnightTxId: accepted.midnight.txId,
        }),
      );
    } catch (err) {
      setSaveError(errorMessage(err));
    }
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!secret || rating === 0) return;
    setBusy(true);
    setResult(null);
    try {
      const outcome = await submitReview(
        {
          sellerKey: sellerKeyFromSlug(slug),
          secret,
          rating,
          reviewHash: hashReview({
            sellerSlug: slug,
            rating,
            text: text.trim(),
          }),
        },
        setStage,
      );
      setResult(outcome);
      if (outcome.status === "accepted") await save(outcome);
    } catch (err) {
      setResult({ status: "error", message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  if (secret === null) return <Notice tone="error">{T.badLink}</Notice>;
  if (sellerError) return <Notice tone="error">{sellerError}</Notice>;
  if (secret === undefined || sellerName === null) {
    return <p className="text-ink/70">{STRINGS.common.loading}</p>;
  }

  if (saved) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <Card className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary-tint text-primary">
            <CircleCheck size={28} strokeWidth={1.75} aria-hidden />
          </span>
          <h1 className="mt-2 text-xl font-bold text-ink">{T.doneTitle}</h1>
          <p className="mt-1 text-sm text-ink/70">{T.doneBody}</p>
          <div className="mt-3 flex items-center justify-center gap-2">
            <Stars value={saved.rating} size="sm" />
            <VerifiedTag />
          </div>
          <Link
            href={`/s/${slug}`}
            className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
          >
            {T.seeTrustPage}
          </Link>
        </Card>
      </div>
    );
  }

  const locked = busy || result?.status === "accepted";
  const charsLeft = LIMITS.reviewTextMax - text.length;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-ink">
          {T.heading(sellerName)}
        </h1>
        <p className="mt-1 text-sm text-ink/70">{T.lead}</p>
      </div>
      <Card>
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <div>
            <p className="mb-1 text-sm font-medium">{T.ratingLabel}</p>
            <Stars
              value={rating}
              onChange={locked ? undefined : setRating}
              size="lg"
              label={T.ratingLabel}
            />
            {rating === 0 ? (
              <p className="mt-1 text-xs text-slate-500">{T.pickRating}</p>
            ) : null}
          </div>
          <Field label={T.textLabel} hint={T.charsLeft(charsLeft)}>
            <textarea
              className={`${INPUT_CLASS} min-h-32`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={T.textPlaceholder}
              maxLength={LIMITS.reviewTextMax}
              disabled={locked}
              required
            />
          </Field>
          <Button
            type="submit"
            className="w-full py-3 text-base"
            disabled={
              locked ||
              rating === 0 ||
              text.trim().length < LIMITS.reviewTextMin
            }
          >
            {T.submit}
          </Button>
          <p className="text-xs text-slate-500">{T.privacy}</p>
          <p className="text-xs text-slate-500">{T.rules}</p>
        </form>
      </Card>
      <ProofStep stage={stage} result={result} />
      {result?.status === "accepted" && !saveError ? (
        <Notice>{T.saving}</Notice>
      ) : null}
      {saveError && result?.status === "accepted" ? (
        <Notice tone="error">
          <p>
            {T.saveFailed} {saveError}
          </p>
          <Button
            variant="secondary"
            className="mt-2"
            onClick={() => void save(result)}
          >
            {T.saveRetry}
          </Button>
        </Notice>
      ) : null}
    </div>
  );
}
