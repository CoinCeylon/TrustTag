/**
 * Talks to the public Midnight indexer (GraphQL v4): HTTP queries with timeout and retry,
 * and the `contractActions` WebSocket subscription (graphql-transport-ws protocol).
 */
import { TrustTagError } from "@trusttag/shared";

/** How the indexer helpers reach the network; injectable for tests. */
export interface IndexerTransport {
  fetchFn: typeof fetch;
  /** WebSocket constructor (browser and Node 22 both have a global one). */
  webSocket: typeof WebSocket;
  timeoutMs: number;
  retries: number;
}

/** Defaults: global fetch and WebSocket, 15 s per request, 2 retries. */
export function defaultTransport(): IndexerTransport {
  return {
    fetchFn: (...args) => fetch(...args),
    webSocket: WebSocket,
    timeoutMs: 15_000,
    retries: 2,
  };
}

function unavailable(message: string): TrustTagError {
  return new TrustTagError("CHAIN_UNAVAILABLE", `Midnight indexer: ${message}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Sends one GraphQL query; retries network errors, 429 and 5xx with backoff. Returns `data`. */
export async function graphqlQuery(
  url: string,
  query: string,
  variables: Record<string, unknown>,
  transport: IndexerTransport,
): Promise<unknown> {
  let lastError = unavailable("no answer");
  for (let attempt = 0; attempt <= transport.retries; attempt += 1) {
    if (attempt > 0) await sleep(250 * 2 ** (attempt - 1));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), transport.timeoutMs);
    try {
      const response = await transport.fetchFn(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = unavailable(`HTTP ${response.status}`);
        continue;
      }
      if (!response.ok) throw unavailable(`HTTP ${response.status}`);
      const body = (await response.json()) as {
        data?: unknown;
        errors?: { message: string }[];
      };
      if (body.errors?.length)
        throw unavailable(body.errors[0]?.message ?? "error");
      return body.data;
    } catch (error) {
      if (error instanceof TrustTagError) throw error;
      lastError = unavailable(
        controller.signal.aborted ? "request timed out" : "network error",
      );
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

/** One contract action as streamed by the indexer, with the contract state after it. */
export interface StreamedAction {
  kind: string;
  state: string;
  blockHeight: number;
}

const ACTIONS_SUBSCRIPTION = `subscription Actions($address: HexEncoded!, $height: Int!) {
  contractActions(address: $address, offset: { height: $height }) {
    __typename
    state
    transaction { block { height } }
  }
}`;

/**
 * Streams the contract's actions in ledger order from `fromHeight`, calling `onAction` for each,
 * until it returns true ("I have what I need"). Rejects with CHAIN_UNAVAILABLE on timeout or error.
 */
export function streamContractActions(
  wsUrl: string,
  address: string,
  fromHeight: number,
  onAction: (action: StreamedAction) => boolean,
  transport: IndexerTransport,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const ws = new transport.webSocket(wsUrl, "graphql-transport-ws");
    let settled = false;
    const finish = (error?: TrustTagError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.close();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(
      () => finish(unavailable("timed out reading contract history")),
      transport.timeoutMs * 4,
    );

    ws.onopen = () => ws.send(JSON.stringify({ type: "connection_init" }));
    ws.onerror = () => finish(unavailable("WebSocket error"));
    ws.onclose = () => finish(unavailable("WebSocket closed early"));
    ws.onmessage = (event: MessageEvent) => {
      const message = JSON.parse(String(event.data)) as {
        type: string;
        payload?: {
          data?: { contractActions?: unknown };
          errors?: { message: string }[];
        };
      };
      if (message.type === "connection_ack") {
        ws.send(
          JSON.stringify({
            id: "1",
            type: "subscribe",
            payload: {
              query: ACTIONS_SUBSCRIPTION,
              variables: { address, height: fromHeight },
            },
          }),
        );
      } else if (message.type === "next") {
        const action = toStreamedAction(message.payload?.data?.contractActions);
        if (!action) {
          finish(
            unavailable(message.payload?.errors?.[0]?.message ?? "bad action"),
          );
        } else if (onAction(action)) {
          finish();
        }
      } else if (message.type === "error" || message.type === "complete") {
        finish(unavailable("subscription ended unexpectedly"));
      }
    };
  });
}

function toStreamedAction(raw: unknown): StreamedAction | null {
  const action = raw as {
    __typename?: unknown;
    state?: unknown;
    transaction?: { block?: { height?: unknown } };
  } | null;
  const height = action?.transaction?.block?.height;
  if (
    typeof action?.__typename !== "string" ||
    typeof action.state !== "string" ||
    typeof height !== "number"
  ) {
    return null;
  }
  return { kind: action.__typename, state: action.state, blockHeight: height };
}
