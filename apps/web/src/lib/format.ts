/** Date and number formatting for the UI. */

/** "13 Dec 2026". */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Colombo",
  });
}

/** "13 Dec, 14:05" (Sri Lanka time). */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Colombo",
  });
}

/** "December 2026", for "Active since". */
export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Colombo",
  });
}

/** The website's own base URL: the page's address in the browser, WEB_BASE_URL on the server. */
export function webBaseUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return (process.env.WEB_BASE_URL || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}

/** Public trust page URL for a seller. */
export function trustPageUrl(slug: string): string {
  return `${webBaseUrl()}/s/${slug}`;
}
