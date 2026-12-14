import { DEMO_SHOP_PORT, redirectToDemoSite } from "@/lib/demo-sites";

/** "/demo-shop": leads to the demo shop's own site (apps/demo-shop). */
export function GET(request: Request): Response {
  return redirectToDemoSite(request, DEMO_SHOP_PORT);
}
