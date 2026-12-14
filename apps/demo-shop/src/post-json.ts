/** Server-to-server JSON calls, like one company's system calling another's. */
import { TrustTagError, type ErrorBody } from "@trusttag/shared";

/** POSTs JSON. Throws a TrustTagError with the other side's message if it fails. */
export async function postJson(url: string, body: unknown): Promise<void> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new TrustTagError("INTERNAL", `Cannot reach ${new URL(url).origin}.`);
  }
  if (res.ok) return;
  const json = (await res
    .json()
    .catch(() => null)) as Partial<ErrorBody> | null;
  throw new TrustTagError(
    json?.error?.code ?? "INTERNAL",
    json?.error?.message ?? `HTTP ${res.status}`,
  );
}
