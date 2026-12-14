/** The demo shop and courier are separate sites (apps/demo-shop, apps/demo-courier). */

export const DEMO_SHOP_PORT = 3001;
export const DEMO_COURIER_PORT = 3002;

/** Redirects to a demo site: the host this site was opened with, on the demo site's port. */
export function redirectToDemoSite(request: Request, port: number): Response {
  const asked = new URL(request.url);
  const host = request.headers.get("host") ?? asked.host;
  const target = new URL(`http://${host}`);
  target.port = String(port);
  target.search = asked.search;
  return new Response(null, {
    status: 307,
    headers: { location: target.toString() },
  });
}
