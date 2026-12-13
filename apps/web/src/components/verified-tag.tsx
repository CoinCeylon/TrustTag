/** The one shared "Verified Purchase" tag shown on every review. */
import { STRINGS } from "@/lib/strings";

/** Green "Verified Purchase" pill. */
export function VerifiedTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
      <span aria-hidden>✓</span>
      {STRINGS.verifiedTag}
    </span>
  );
}
