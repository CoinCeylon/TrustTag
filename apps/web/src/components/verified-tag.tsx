/** The one shared "Verified Purchase" tag shown on every review. */
import { CircleCheck } from "lucide-react";
import { STRINGS } from "@/lib/strings";

/** Accent "Verified Purchase" pill. */
export function VerifiedTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-accent-dark ring-1 ring-inset ring-accent/40">
      <CircleCheck size={14} strokeWidth={1.75} aria-hidden />
      {STRINGS.verifiedTag}
    </span>
  );
}
