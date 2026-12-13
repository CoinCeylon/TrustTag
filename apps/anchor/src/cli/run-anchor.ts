/**
 * CLI entry point for the optional Cardano anchor service.
 * Usage:
 *   pnpm --filter @trusttag/anchor anchor:once [--force]
 *   pnpm --filter @trusttag/anchor anchor:start
 */
import { createCardanoAnchorStore } from '../cardano/index.js';
import { loadRootEnv } from '../env.js';
import { logError, logInfo } from '../logger.js';
import { createMidnightReader, DEFAULT_MIDNIGHT_CONTRACT_ADDRESS } from '../midnight/index.js';
import { createAnchorHttpServer, DEFAULT_ANCHOR_PORT } from '../service/http.js';
import { DEFAULT_ANCHOR_INTERVAL_MS, runCheckpointOnce, startAnchorLoop } from '../service/runner.js';

async function main(): Promise<void> {
  loadRootEnv();
  const args = new Set(process.argv.slice(2));
  const once = args.has('--once');
  const force = args.has('--force');

  const midnight = createMidnightReader(process.env);
  const cardano = createCardanoAnchorStore(process.env);

  if (once) {
    const result = await runCheckpointOnce({ midnight, cardano, force });
    logInfo('anchor:once completed', { result });
    return;
  }

  const intervalMs = Number(process.env.ANCHOR_INTERVAL_MS ?? DEFAULT_ANCHOR_INTERVAL_MS);
  const port = Number(process.env.ANCHOR_PORT ?? DEFAULT_ANCHOR_PORT);
  const contractAddress = process.env.MIDNIGHT_CONTRACT_ADDRESS ?? DEFAULT_MIDNIGHT_CONTRACT_ADDRESS;

  const loop = startAnchorLoop({
    midnight,
    cardano,
    force,
    intervalMs,
    onResult: (result) => logInfo('anchor tick', { result }),
    onError: (err) => logError('anchor tick failed', { message: err instanceof Error ? err.message : String(err) }),
  });

  const server = createAnchorHttpServer({ midnight, cardano, contractAddress });
  server.listen(port, () => {
    logInfo('anchor service listening', {
      port,
      intervalMs,
      midnight: midnight.mode,
      cardano: cardano.mode,
    });
  });

  const shutdown = (): void => {
    loop.stop();
    server.close();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logError('anchor failed', { message: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
});
