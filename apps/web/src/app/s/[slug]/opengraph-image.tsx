/**
 * The link-preview picture WhatsApp and Facebook show when someone pastes a trust page link:
 * seller name, rating, stars and verified deliveries, drawn from live numbers.
 * Stars and the tick are drawn as SVG, because the built-in image font has no ★ or ✓.
 */
import { ImageResponse } from "next/og";
import type { TrustSummary } from "@trusttag/shared";
import { getTrustSummary } from "@/lib/api";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.trust;

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TrustTag verified reviews";

const PRIMARY = "#0F5C5C";
const ACCENT = "#E0A526";
const SUCCESS = "#2E7D32";
const SURFACE = "#F6F8F7";
const INK = "#15201F";
const STAR_EMPTY = "#CBD5E1";
const STAR_PATH =
  "M12 2l2.95 6.3 6.9.75-5.15 4.65 1.45 6.8L12 17.05 5.85 20.5l1.45-6.8L2.15 9.05l6.9-.75z";

type Props = { params: Promise<{ slug: string }> };

/** One star, filled from the left by `fill` (0 to 1). */
function Star({ fill, id }: { fill: number; id: string }) {
  const percent = `${Math.round(fill * 100)}%`;
  return (
    <svg width="64" height="64" viewBox="0 0 24 24">
      <defs>
        <linearGradient id={id}>
          <stop offset={percent} stopColor={ACCENT} />
          <stop offset={percent} stopColor={STAR_EMPTY} />
        </linearGradient>
      </defs>
      <path d={STAR_PATH} fill={`url(#${id})`} />
    </svg>
  );
}

function Tick({ px }: { px: number }) {
  return (
    <div
      style={{
        display: "flex",
        width: px,
        height: px,
        borderRadius: px / 4,
        background: PRIMARY,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width={px * 0.6} height={px * 0.6} viewBox="0 0 24 24">
        <path
          d="M4 12.5l5 5L20 6.5"
          stroke="white"
          strokeWidth="3.2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

async function loadSummary(slug: string): Promise<TrustSummary | null> {
  try {
    return await getTrustSummary(slug);
  } catch {
    return null;
  }
}

/** The preview image for /s/[slug]. */
export default async function OpenGraphImage({ params }: Props) {
  const { slug } = await params;
  const summary = await loadSummary(slug);
  const rating = summary?.ratingAverage ?? null;

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: 64,
        background: SURFACE,
        color: INK,
        fontSize: 32,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <Tick px={56} />
        <div style={{ display: "flex", fontSize: 34, color: SUCCESS }}>
          {T.verifiedBy}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div
          style={{
            display: "flex",
            fontSize: summary && summary.sellerName.length > 22 ? 72 : 88,
            fontWeight: 700,
            color: PRIMARY,
            lineHeight: 1.05,
          }}
        >
          {summary ? summary.sellerName : STRINGS.app.name}
        </div>
        {summary ? (
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            {rating === null ? (
              <div style={{ display: "flex", fontSize: 48 }}>{T.newSeller}</div>
            ) : (
              <>
                <div style={{ display: "flex", fontSize: 96, fontWeight: 700 }}>
                  {rating.toFixed(1)}
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      id={`s${n}`}
                      fill={Math.max(0, Math.min(1, rating - (n - 1)))}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}
        {summary ? (
          <div style={{ display: "flex", fontSize: 40, color: "#334155" }}>
            {`${T.deliveries(summary.verifiedDeliveryCount)}  ·  ${T.reviews(summary.reviewCount)}`}
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 40, color: "#334155" }}>
            {STRINGS.app.headerNote}
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "2px solid #E2E8F0",
          paddingTop: 28,
          fontSize: 28,
          color: "#64748B",
        }}
      >
        <div style={{ display: "flex" }}>{T.ogFooter}</div>
        <div
          style={{
            display: "flex",
            fontWeight: 700,
            color: PRIMARY,
            fontSize: 34,
          }}
        >
          {STRINGS.app.name}
        </div>
      </div>
    </div>,
    size,
  );
}
