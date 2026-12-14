import { DEMO_COURIER_PORT, redirectToDemoSite } from "@/lib/demo-sites";

/** "/demo-courier": leads to the demo courier's own site (apps/demo-courier). */
export function GET(request: Request): Response {
  return redirectToDemoSite(request, DEMO_COURIER_PORT);
}
