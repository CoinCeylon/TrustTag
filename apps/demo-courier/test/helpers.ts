/** Test helpers: real HTTP servers on free ports. */
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type Express } from "express";

const servers: Server[] = [];

/** Starts an app on a free port and returns its URL. */
export async function listen(app: Express): Promise<string> {
  const server = await new Promise<Server>((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });
  servers.push(server);
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

/** Stops every server started by listen(). */
export function closeAll(): void {
  for (const server of servers.splice(0)) server.close();
}

/** One request a stub received. */
export interface Received {
  path: string;
  body: unknown;
}

/** A stand-in for another company's system: records requests and gives a fixed answer. */
export async function startStub(
  status: number,
  answer: unknown,
): Promise<{ url: string; received: Received[] }> {
  const received: Received[] = [];
  const app = express();
  app.use(express.json());
  app.use((req, res) => {
    received.push({ path: req.path, body: req.body });
    res.status(status).json(answer);
  });
  return { url: await listen(app), received };
}

/** Sends a JSON request. */
export function send(
  url: string,
  method: string,
  body?: unknown,
): Promise<Response> {
  return fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
