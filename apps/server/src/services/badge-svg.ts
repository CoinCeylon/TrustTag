/** Seller badge SVG: "✓ TrustTag | ★ 4.6 · 38 verified deliveries", for posts and websites. */
import type { TrustSummary } from "@trusttag/shared";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Rough text width for the badge layout (no font metrics on the server). */
function textWidth(text: string, size: number): number {
  return Math.ceil(text.length * size * 0.58);
}

/** Renders the badge for a seller's trust summary. */
export function renderBadgeSvg(summary: TrustSummary): string {
  const rating =
    summary.ratingAverage === null
      ? "New seller"
      : `★ ${summary.ratingAverage.toFixed(1)}`;
  const deliveries = `${summary.verifiedDeliveryCount} verified ${summary.verifiedDeliveryCount === 1 ? "delivery" : "deliveries"}`;
  const left = "✓ TrustTag";
  const right = `${rating} · ${deliveries}`;
  const leftW = textWidth(left, 13) + 20;
  const rightW = textWidth(right, 13) + 20;
  const width = leftW + rightW;
  const label = `${summary.sellerName} on TrustTag: ${right}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28" role="img" aria-label="${escapeXml(label)}">
  <title>${escapeXml(label)}</title>
  <rect width="${width}" height="28" rx="6" fill="#2E7D32"/>
  <rect width="${leftW}" height="28" rx="6" fill="#1F4E79"/>
  <rect x="${leftW - 6}" width="6" height="28" fill="#1F4E79"/>
  <g fill="#fff" font-family="Inter,Segoe UI,Helvetica,Arial,sans-serif" font-size="13" font-weight="600">
    <text x="10" y="18.5">${escapeXml(left)}</text>
    <text x="${leftW + 10}" y="18.5">${escapeXml(right)}</text>
  </g>
</svg>`;
}
