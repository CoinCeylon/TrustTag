/** The one shared "Verified Purchase" tag shown on every review. */
import { STRINGS } from "@/lib/strings";

/** Accent "Verified Purchase" pill. */
export function VerifiedTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-accent-dark ring-1 ring-inset ring-accent/40">
      <span aria-hidden className="text-accent-dark">
        ✓
      </span>
      {STRINGS.verifiedTag}
    </span>
  );
}
