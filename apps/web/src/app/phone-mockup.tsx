/** Landing hero picture: a phone showing a filled-in trust page (sample content, not live). */
import { Stars } from "@/components/stars";
import { VerifiedTag } from "@/components/verified-tag";
import { STRINGS } from "@/lib/strings";

const S = STRINGS.landing.sample;

/** Phone-shaped mockup of a trust page. Decorative: hidden from screen readers. */
export function PhoneMockup() {
  return (
    <div
      aria-hidden
      className="mx-auto w-60 rounded-[2.25rem] border-[6px] border-ink bg-ink p-1 shadow-xl"
    >
      <div className="overflow-hidden rounded-[1.75rem] bg-surface">
        <div className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-ink/80" />
        <div className="space-y-2 p-3">
          <div className="rounded-xl bg-white p-3 text-center shadow-sm">
            <p className="font-bold text-ink">{S.sellerName}</p>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <Stars value={S.rating} size="sm" />
              <span className="text-sm font-bold text-ink">
                {S.rating.toFixed(1)}
              </span>
            </div>
            <p className="mt-1 text-xs text-ink/70">
              {STRINGS.landing.exampleDeliveries(S.deliveries)}
            </p>
          </div>
          {S.reviews.map((review) => (
            <div
              key={review.text}
              className="space-y-1.5 rounded-xl bg-white p-3 shadow-sm"
            >
              <Stars value={review.rating} size="sm" />
              <p className="text-xs text-ink">“{review.text}”</p>
              <VerifiedTag />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
