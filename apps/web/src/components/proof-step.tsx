"use client";

/**
 * <ProofStep> (owned by P2): shows the buyer, in plain words, what happens while their review
 * is proved and recorded on Midnight. P5's review page (/r/[slug]) keeps the stage from
 * submitReview's onStage callback and passes it in, plus the result when it arrives:
 *
 *   const [stage, setStage] = useState<SubmitStage | null>(null);
 *   const [result, setResult] = useState<SubmitReviewResult | null>(null);
 *   setResult(await submitReview(input, setStage));
 *   <ProofStep stage={stage} result={result} />
 *
 * It never sees the review pass secret.
 */
import type { SubmitReviewResult, SubmitStage } from "@trusttag/shared";

/** Props for <ProofStep />. */
export interface ProofStepProps {
  /** The latest stage from submitReview's onStage; null before the buyer presses submit. */
  stage: SubmitStage | null;
  /** submitReview's answer once it arrives; null while still working. */
  result?: SubmitReviewResult | null;
}

/** One line of the progress list. */
export interface ProofStepRow {
  stage: SubmitStage;
  label: string;
  hint: string;
  status: "done" | "active" | "waiting" | "stopped";
}

const STEPS: readonly { stage: SubmitStage; label: string; hint: string }[] = [
  {
    stage: "preparing",
    label: "Getting your review ready",
    hint: "Checking your review link.",
  },
  {
    stage: "proving",
    label: "Proving you're a real buyer",
    hint: "A zero-knowledge proof shows your link is real without saying who you are.",
  },
  {
    stage: "submitting",
    label: "Recording on Midnight",
    hint: "Sending the proof and your rating to the blockchain. This takes about 20 seconds.",
  },
  {
    stage: "confirming",
    label: "Confirming",
    hint: "Waiting for the blockchain to accept it.",
  },
];

/** What each final answer means for the buyer, in plain words. */
export function resultMessage(result: SubmitReviewResult): {
  tone: "success" | "problem";
  text: string;
} {
  switch (result.status) {
    case "accepted":
      return {
        tone: "success",
        text: "Review posted. Midnight verified you bought from this seller, without learning who you are.",
      };
    case "already_used":
      return {
        tone: "problem",
        text: "This review pass has already been used. Each purchase gets one review.",
      };
    case "invalid_pass":
      return {
        tone: "problem",
        text: "This review link isn't valid for this seller. Check you opened the full link.",
      };
    case "error":
      return { tone: "problem", text: result.message };
  }
}

/** Works out each row's status from the current stage and result (pure, so it is easy to test). */
export function proofStepRows(
  stage: SubmitStage | null,
  result?: SubmitReviewResult | null,
): ProofStepRow[] {
  const current =
    stage === null ? -1 : STEPS.findIndex((s) => s.stage === stage);
  const accepted = result?.status === "accepted";
  const stopped = result !== null && result !== undefined && !accepted;
  return STEPS.map((step, index) => {
    let status: ProofStepRow["status"] = "waiting";
    if (accepted || index < current) status = "done";
    else if (index === current) status = stopped ? "stopped" : "active";
    return { ...step, status };
  });
}

const ICONS: Record<ProofStepRow["status"], string> = {
  done: "✓",
  active: "",
  waiting: "•",
  stopped: "✕",
};

/** Step-by-step progress for proving and recording a review on Midnight. */
export function ProofStep({ stage, result = null }: ProofStepProps) {
  if (stage === null && result === null) return null;
  const rows = proofStepRows(stage, result);
  const message = result ? resultMessage(result) : null;

  return (
    <section
      aria-label="Review proof progress"
      className="rounded-2xl border border-card-border border-t-4 border-t-primary bg-white p-4 text-ink shadow-sm"
    >
      <ol className="space-y-3" aria-live="polite">
        {rows.map((row) => (
          <li key={row.stage} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={
                row.status === "done"
                  ? "mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-white"
                  : row.status === "stopped"
                    ? "mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white"
                    : row.status === "active"
                      ? "mt-0.5 h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent"
                      : "mt-0.5 flex h-5 w-5 items-center justify-center text-slate-400"
              }
            >
              {ICONS[row.status]}
            </span>
            <div>
              <p
                className={
                  row.status === "waiting"
                    ? "text-sm text-slate-500"
                    : "text-sm font-medium text-primary"
                }
              >
                {row.label}
                <span className="sr-only"> ({row.status})</span>
              </p>
              {row.status === "active" ? (
                <p className="mt-0.5 text-xs text-slate-600">{row.hint}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {message ? (
        <p
          role={message.tone === "problem" ? "alert" : "status"}
          className={
            message.tone === "success"
              ? "mt-4 rounded-lg bg-success/10 p-3 text-sm text-success"
              : "mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
          }
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
