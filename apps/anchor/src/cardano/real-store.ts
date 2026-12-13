/**
 * Real Cardano Preprod anchor store powered by Mesh SDK.
 * Supports Blockfrost when BLOCKFROST_PROJECT_ID is set, and falls back to Koios Preprod
 * (zero-account free API) otherwise. Always targets Preprod testnet (networkId 0), never mainnet.
 */
import { BlockfrostProvider, KoiosProvider, MeshTxBuilder, MeshWallet } from '@meshsdk/core';
import {
  ANCHOR_METADATA_LABEL,
  CheckpointSchema,
  parseCheckpoint,
  type Checkpoint,
} from '@trusttag/anchor-core';
import { TrustTagError } from '@trusttag/shared';
import { z } from 'zod';
import {
  cardanoPreprodExplorerTxUrl,
  type AnchoredCheckpoint,
  type CardanoAnchorStore,
} from './types.js';

const KOIOS_PREPROD_BASE = 'https://preprod.koios.rest/api/v1';
const BLOCKFROST_PREPROD_BASE = 'https://cardano-preprod.blockfrost.io/api/v0';
const SELF_SEND_LOVELACE = '1500000';

/** Configuration for the Cardano Preprod store. */
export interface RealCardanoStoreConfig {
  /** Space-separated 15 or 24-word mnemonic for signing checkpoint txs. Optional for read-only verify. */
  mnemonic?: string;
  /** Optional Preprod address (addr_test1...) whose txs are scanned when using Koios without a mnemonic. */
  anchorAddress?: string;
  /** Optional Blockfrost Preprod project ID; when omitted, Koios Preprod is used automatically. */
  blockfrostProjectId?: string;
  /** Custom Koios API base URL (defaults to https://preprod.koios.rest/api/v1). */
  koiosBaseUrl?: string;
  /** Custom Blockfrost API base URL (defaults to https://cardano-preprod.blockfrost.io/api/v0). */
  blockfrostBaseUrl?: string;
  /** Optional custom fetch implementation (useful in tests). */
  fetchFn?: typeof fetch;
  /** Optional custom submitter (useful in tests without live UTxOs). */
  submitCheckpointTx?: (checkpoint: Checkpoint) => Promise<string>;
}

const KoiosAddressTxSchema = z.array(
  z.object({
    tx_hash: z.string(),
    block_height: z.number().int().nonnegative().optional(),
  }),
);

const KoiosTxMetadataSchema = z.array(
  z.object({
    tx_hash: z.string(),
    metadata: z.record(z.string(), z.unknown()).nullable(),
  }),
);

const BlockfrostLabelListSchema = z.array(
  z.object({
    tx_hash: z.string(),
    json_metadata: z.unknown(),
  }),
);

const BlockfrostTxMetadataSchema = z.array(
  z.object({
    label: z.string(),
    json_metadata: z.unknown(),
  }),
);

/** Generates a fresh 24-word mnemonic and its Cardano Preprod (testnet) address. */
export async function generatePreprodWallet(): Promise<{ mnemonic: string; address: string }> {
  const words = MeshWallet.brew(false);
  if (!Array.isArray(words)) {
    throw new TrustTagError('INTERNAL', 'MeshWallet.brew(false) did not return a mnemonic word list.');
  }
  const provider = new KoiosProvider('preprod');
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: 'mnemonic', words },
  });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  return { mnemonic: words.join(' '), address };
}

/** Derives the Cardano Preprod (testnet) address for an existing mnemonic phrase. */
export async function derivePreprodAddress(mnemonic: string): Promise<string> {
  const words = mnemonic.trim().split(/\s+/).filter(Boolean);
  if (words.length !== 12 && words.length !== 15 && words.length !== 24) {
    throw new TrustTagError('VALIDATION_FAILED', 'Cardano mnemonic must contain 12, 15, or 24 words.');
  }
  const provider = new KoiosProvider('preprod');
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: 'mnemonic', words },
  });
  await wallet.init();
  return wallet.getChangeAddress();
}

function makeRecord(checkpoint: Checkpoint, txId: string, blockHeight?: number): AnchoredCheckpoint {
  return {
    checkpoint,
    ref: {
      chain: 'cardano',
      txId,
      explorerUrl: cardanoPreprodExplorerTxUrl(txId),
      mock: false,
    },
    ...(blockHeight !== undefined ? { blockHeight } : {}),
  };
}

/** Creates a live Cardano Preprod anchor store using Blockfrost (if configured) or Koios. */
export function createRealCardanoStore(config: RealCardanoStoreConfig = {}): CardanoAnchorStore {
  const fetchFn = config.fetchFn ?? globalThis.fetch;
  const koiosBase = (config.koiosBaseUrl?.trim() || KOIOS_PREPROD_BASE).replace(/\/+$/, '');
  const blockfrostBase = (config.blockfrostBaseUrl?.trim() || BLOCKFROST_PREPROD_BASE).replace(/\/+$/, '');
  const blockfrostProjectId = config.blockfrostProjectId?.trim() || undefined;
  const mnemonic = config.mnemonic?.trim() || undefined;
  const labelKey = String(ANCHOR_METADATA_LABEL);

  let cachedWallet: MeshWallet | null = null;
  let cachedAddress: string | undefined = config.anchorAddress?.trim() || undefined;

  function makeProvider(): BlockfrostProvider | KoiosProvider {
    return blockfrostProjectId
      ? new BlockfrostProvider(blockfrostProjectId)
      : new KoiosProvider('preprod');
  }

  async function getWallet(): Promise<MeshWallet> {
    if (cachedWallet) return cachedWallet;
    if (!mnemonic) {
      throw new TrustTagError(
        'CHAIN_UNAVAILABLE',
        'CARDANO_ANCHOR_MNEMONIC is required to publish checkpoints to Cardano Preprod.',
      );
    }
    const words = mnemonic.split(/\s+/).filter(Boolean);
    const provider = makeProvider();
    const wallet = new MeshWallet({
      networkId: 0,
      fetcher: provider,
      submitter: provider,
      key: { type: 'mnemonic', words },
    });
    await wallet.init();
    cachedWallet = wallet;
    cachedAddress = await wallet.getChangeAddress();
    return wallet;
  }

  async function resolveAnchorAddress(): Promise<string | undefined> {
    if (cachedAddress) return cachedAddress;
    if (!mnemonic) return undefined;
    const wallet = await getWallet();
    cachedAddress = await wallet.getChangeAddress();
    return cachedAddress;
  }

  async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchFn(url, init);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Cardano API request failed: ${message}`);
    }
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Cardano API HTTP ${response.status} from ${url}`);
    }
    return (await response.json()) as unknown;
  }

  async function publishCheckpoint(checkpoint: Checkpoint): Promise<AnchoredCheckpoint> {
    const valid = CheckpointSchema.parse(checkpoint);
    if (config.submitCheckpointTx) {
      const txId = await config.submitCheckpointTx(valid);
      return makeRecord(valid, txId);
    }

    const wallet = await getWallet();
    const address = await wallet.getChangeAddress();
    const utxos = await wallet.getUtxos();
    if (utxos.length === 0) {
      throw new TrustTagError(
        'CHAIN_UNAVAILABLE',
        `Anchor wallet ${address} has no test ADA on Cardano Preprod. Fund it at the Preprod faucet first.`,
      );
    }

    try {
      const provider = makeProvider();
      const txBuilder = new MeshTxBuilder({ fetcher: provider, submitter: provider });
      const unsignedTx = await txBuilder
        .txOut(address, [{ unit: 'lovelace', quantity: SELF_SEND_LOVELACE }])
        .metadataValue(ANCHOR_METADATA_LABEL, valid)
        .changeAddress(address)
        .selectUtxosFrom(utxos)
        .complete();
      const signedTx = await wallet.signTx(unsignedTx);
      const txId = await wallet.submitTx(signedTx);
      return makeRecord(valid, txId);
    } catch (err) {
      if (err instanceof TrustTagError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Failed to publish checkpoint to Cardano Preprod: ${message}`);
    }
  }

  async function listViaBlockfrost(contractAddress?: string): Promise<AnchoredCheckpoint[]> {
    const raw = await fetchJson(`${blockfrostBase}/metadata/txs/labels/${labelKey}?order=desc&count=50`, {
      headers: { project_id: blockfrostProjectId ?? '' },
    });
    if (raw === null) return [];
    const parsed = BlockfrostLabelListSchema.safeParse(raw);
    if (!parsed.success) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected Blockfrost metadata list response.');
    }
    const items: AnchoredCheckpoint[] = [];
    for (const row of parsed.data) {
      const cp = parseCheckpoint(row.json_metadata);
      if (!cp) continue;
      if (contractAddress && cp.c !== contractAddress) continue;
      items.push(makeRecord(cp, row.tx_hash));
    }
    return items;
  }

  async function listViaKoios(contractAddress?: string): Promise<AnchoredCheckpoint[]> {
    const address = await resolveAnchorAddress();
    if (!address) return [];

    const txListRaw = await fetchJson(`${koiosBase}/address_txs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ _addresses: [address] }),
    });
    if (txListRaw === null) return [];
    const txList = KoiosAddressTxSchema.safeParse(txListRaw);
    if (!txList.success) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected Koios address_txs response.');
    }
    if (txList.data.length === 0) return [];

    const heights = new Map<string, number | undefined>();
    const hashes = txList.data.slice(0, 50).map((row) => {
      heights.set(row.tx_hash, row.block_height);
      return row.tx_hash;
    });

    const metaRaw = await fetchJson(`${koiosBase}/tx_metadata`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ _tx_hashes: hashes }),
    });
    if (metaRaw === null) return [];
    const metaList = KoiosTxMetadataSchema.safeParse(metaRaw);
    if (!metaList.success) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected Koios tx_metadata response.');
    }

    const items: AnchoredCheckpoint[] = [];
    for (const row of metaList.data) {
      const payload = row.metadata?.[labelKey];
      const cp = parseCheckpoint(payload);
      if (!cp) continue;
      if (contractAddress && cp.c !== contractAddress) continue;
      items.push(makeRecord(cp, row.tx_hash, heights.get(row.tx_hash)));
    }
    items.sort((a, b) => (a.checkpoint.at < b.checkpoint.at ? 1 : a.checkpoint.at > b.checkpoint.at ? -1 : 0));
    return items;
  }

  async function getCheckpointByTx(txId: string): Promise<AnchoredCheckpoint | null> {
    if (blockfrostProjectId) {
      const raw = await fetchJson(`${blockfrostBase}/txs/${txId}/metadata`, {
        headers: { project_id: blockfrostProjectId },
      });
      if (raw === null) return null;
      const parsed = BlockfrostTxMetadataSchema.safeParse(raw);
      if (!parsed.success) {
        throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected Blockfrost tx metadata response.');
      }
      const entry = parsed.data.find((item) => item.label === labelKey);
      const cp = parseCheckpoint(entry?.json_metadata);
      return cp ? makeRecord(cp, txId) : null;
    }

    const raw = await fetchJson(`${koiosBase}/tx_metadata`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ _tx_hashes: [txId] }),
    });
    if (raw === null) return null;
    const parsed = KoiosTxMetadataSchema.safeParse(raw);
    if (!parsed.success) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected Koios tx_metadata response.');
    }
    const row = parsed.data.find((item) => item.tx_hash === txId);
    const cp = parseCheckpoint(row?.metadata?.[labelKey]);
    return cp ? makeRecord(cp, txId) : null;
  }

  return {
    mode: 'real',
    publishCheckpoint,
    async listCheckpoints(contractAddress?: string): Promise<AnchoredCheckpoint[]> {
      return blockfrostProjectId
        ? listViaBlockfrost(contractAddress)
        : listViaKoios(contractAddress);
    },
    async getLatestCheckpoint(contractAddress?: string): Promise<AnchoredCheckpoint | null> {
      const items = blockfrostProjectId
        ? await listViaBlockfrost(contractAddress)
        : await listViaKoios(contractAddress);
      return items[0] ?? null;
    },
    getCheckpointByTx,
    explorerTxUrl: cardanoPreprodExplorerTxUrl,
  };
}
