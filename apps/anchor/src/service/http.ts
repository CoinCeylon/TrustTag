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

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: { code: 'VALIDATION_FAILED', message: 'Method not allowed.' } });
      return;
    }

    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;

    try {
      if (pathname === '/health') {
        sendJson(res, 200, {
          ok: true,
          enabled: options.cardano.mode !== 'disabled',
          midnight: options.midnight.mode,
          cardano: options.cardano.mode,
        });
        return;
      }

      if (pathname === '/checkpoints') {
        const items = await options.cardano.listCheckpoints(options.contractAddress);
        sendJson(res, 200, { items });
        return;
      }

      if (pathname === '/checkpoints/latest') {
        const latest = await options.cardano.getLatestCheckpoint(options.contractAddress);
        sendJson(res, 200, { latest });
        return;
      }

      const proofMatch = pathname.match(/^\/proof\/([^/]+)$/);
      if (proofMatch?.[1]) {
        const nullifier = decodeURIComponent(proofMatch[1]);
        if (!isHex32(nullifier)) {
          throw new TrustTagError('VALIDATION_FAILED', 'Nullifier must be 64 lowercase hex characters.');
        }
        const latest = await options.cardano.getLatestCheckpoint(options.contractAddress);
        if (!latest) {
          sendJson(res, 200, { anchored: false, latest: null, proof: null });
          return;
        }
        const entries = await options.midnight.readReviewLog({ blockHeight: latest.checkpoint.h });
        const proof = inclusionProof(entries, nullifier);
        sendJson(res, 200, {
          anchored: proof !== null,
          latest,
          proof,
        });
        return;
      }

      sendJson(res, 404, { error: { code: 'VALIDATION_FAILED', message: 'Route not found.' } });
    } catch (err) {
      if (err instanceof TrustTagError) {
        sendJson(res, err.httpStatus, err.toBody());
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      sendJson(res, 500, { error: { code: 'INTERNAL', message } });
    }
  });
}
