/**
 * Tiny read-only HTTP server exposing latest Cardano checkpoints and Merkle inclusion proofs.
 * Consumed ONLY by apps/web/src/optional (never by the core server or core web pages).
 */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { inclusionProof } from '@trusttag/anchor-core';
import { isHex32, TrustTagError } from '@trusttag/shared';
import type { CardanoAnchorStore } from '../cardano/types.js';
import type { MidnightReviewReader } from '../midnight/types.js';

/** Default port for the optional anchor status/proof HTTP API. */
export const DEFAULT_ANCHOR_PORT = 4100;

/** Dependencies for the anchor HTTP server. */
export interface AnchorHttpOptions {
  midnight: MidnightReviewReader;
  cardano: CardanoAnchorStore;
  contractAddress?: string;
}

/** Structured JSON response returned by handleAnchorRequest. */
export interface AnchorHttpResponse {
  status: number;
  body: unknown;
}

/** Handles one anchor API request without binding a socket (used by createAnchorHttpServer and tests). */
export async function handleAnchorRequest(
  method: string,
  rawUrl: string,
  options: AnchorHttpOptions,
): Promise<AnchorHttpResponse> {
  if (method !== 'GET') {
    return { status: 405, body: { error: { code: 'VALIDATION_FAILED', message: 'Method not allowed.' } } };
  }

  const pathname = new URL(rawUrl, 'http://localhost').pathname;

  try {
    if (pathname === '/health') {
      return {
        status: 200,
        body: {
          ok: true,
          enabled: options.cardano.mode !== 'disabled',
          midnight: options.midnight.mode,
          cardano: options.cardano.mode,
        },
      };
    }

    if (pathname === '/checkpoints') {
      const items = await options.cardano.listCheckpoints(options.contractAddress);
      return { status: 200, body: { items } };
    }

    if (pathname === '/checkpoints/latest') {
      const latest = await options.cardano.getLatestCheckpoint(options.contractAddress);
      return { status: 200, body: { latest } };
    }

    const proofMatch = pathname.match(/^\/proof\/([^/]+)$/);
    if (proofMatch?.[1]) {
      const nullifier = decodeURIComponent(proofMatch[1]);
      if (!isHex32(nullifier)) {
        throw new TrustTagError('VALIDATION_FAILED', 'Nullifier must be 64 lowercase hex characters.');
      }
      const latest = await options.cardano.getLatestCheckpoint(options.contractAddress);
      if (!latest) {
        return { status: 200, body: { anchored: false, latest: null, proof: null } };
      }
      const entries = await options.midnight.readReviewLog({ blockHeight: latest.checkpoint.h });
      const proof = inclusionProof(entries, nullifier);
      return {
        status: 200,
        body: { anchored: proof !== null, latest, proof },
      };
    }

    return { status: 404, body: { error: { code: 'VALIDATION_FAILED', message: 'Route not found.' } } };
  } catch (err) {
    if (err instanceof TrustTagError) {
      return { status: err.httpStatus, body: err.toBody() };
    }
    const message = err instanceof Error ? err.message : String(err);
    return { status: 500, body: { error: { code: 'INTERNAL', message } } };
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(payload);
}

/** Creates an http.Server serving /health, /checkpoints, /checkpoints/latest and /proof/:nullifier. */
export function createAnchorHttpServer(options: AnchorHttpOptions): http.Server {
  return http.createServer(async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, OPTIONS',
        'access-control-allow-headers': 'content-type',
      });
      res.end();
      return;
    }

    const result = await handleAnchorRequest(req.method ?? 'GET', req.url ?? '/', options);
    sendJson(res, result.status, result.body);
  });
}
