/**
 * Real MidnightReader over the public Midnight indexer. Needs no secret.
 *
 * The contract keeps reviews in a Map keyed by nullifier, which has no insertion order. To give
 * `listReviews` the append-only order INTERFACES §4a promises (index 0, 1, 2, ...), we replay the
 * contract's actions in ledger order and number each review when it first appears. Reviews that
 * first appear in the same action are ordered by nullifier. The result is cached per reader.
 */
import { TrustTagError, type Hex32 } from "@trusttag/shared";
import { assertHex32 } from "../mock/mock-reader.js";
import type {
  MidnightReader,
  MidnightReviewRecord,
  MidnightSellerState,
} from "../types.js";
import type { RealReaderConfig } from "./config.js";
import {
  defaultTransport,
  graphqlQuery,
  streamContractActions,
  type IndexerTransport,
} from "./indexer.js";
import { decodeLedgerState, type DecodedLedger } from "./ledger-state.js";

const CONTRACT_STATE_QUERY = `query State($address: HexEncoded!) {
  contract(address: $address) { state }
}`;

const DEPLOY_HEIGHT_QUERY = `query Deploy($address: HexEncoded!) {
  contractAction(address: $address) {
    __typename
    ... on ContractDeploy { transaction { block { height } } }
    ... on ContractCall { deploy { transaction { block { height } } } }
  }
}`;

/** Extra pieces the reader can be given (tests swap these). */
export interface RealReaderDeps {
  transport: IndexerTransport;
  decode: (stateHex: string) => DecodedLedger;
}

/** Real reader plus the decoded latest ledger, which the operator client also needs. */
export interface RealMidnightReader extends MidnightReader {
  /** Reads and decodes the contract's latest public state. */
  latestLedger(): Promise<DecodedLedger>;
}

/** Creates a MidnightReader that reads P1's deployed contract through the indexer. */
export function createRealMidnightReader(
  config: RealReaderConfig,
  deps: Partial<RealReaderDeps> = {},
): RealMidnightReader {
  const transport = deps.transport ?? defaultTransport();
  const decode = deps.decode ?? decodeLedgerState;
  const log: MidnightReviewRecord[] = [];
  const seen = new Set<Hex32>();
  let nextHeight: number | undefined;

  async function latestLedger(): Promise<DecodedLedger> {
    const data = (await graphqlQuery(
      config.indexerUrl,
      CONTRACT_STATE_QUERY,
      { address: config.contractAddress },
      transport,
    )) as { contract?: { state?: string } | null };
    const state = data.contract?.state;
    if (!state) {
      throw new TrustTagError(
        "CHAIN_UNAVAILABLE",
        `No contract at MIDNIGHT_CONTRACT_ADDRESS on Midnight ${config.network}.`,
      );
    }
    return decode(state);
  }

  async function deployHeight(): Promise<number> {
    const data = (await graphqlQuery(
      config.indexerUrl,
      DEPLOY_HEIGHT_QUERY,
      { address: config.contractAddress },
      transport,
    )) as {
      contractAction?: {
        transaction?: { block?: { height?: number } };
        deploy?: { transaction?: { block?: { height?: number } } };
      } | null;
    };
    const action = data.contractAction;
    const height =
      action?.transaction?.block?.height ??
      action?.deploy?.transaction?.block?.height;
    if (typeof height !== "number") {
      throw new TrustTagError(
        "CHAIN_UNAVAILABLE",
        "Could not find when the contract was deployed.",
      );
    }
    return height;
  }

  /** Brings the cached review log up to the ledger's current review count. */
  async function syncReviewLog(): Promise<void> {
    const target = (await latestLedger()).reviews.size;
    if (seen.size >= target) return;
    const fromHeight = nextHeight ?? (await deployHeight());
    await streamContractActions(
      config.indexerWsUrl,
      config.contractAddress,
      fromHeight,
      (action) => {
        const fresh = [...decode(action.state).reviews.entries()]
          .filter(([nullifier]) => !seen.has(nullifier))
          .sort(([a], [b]) => (a < b ? -1 : 1));
        for (const [nullifier, review] of fresh) {
          seen.add(nullifier);
          log.push({ index: log.length, nullifier, ...review });
        }
        nextHeight = action.blockHeight;
        return seen.size >= target;
      },
      transport,
    );
  }

  return {
    mode: "real",
    contractAddress: config.contractAddress,
    latestLedger,

    async getSellerState(sellerKey: Hex32): Promise<MidnightSellerState> {
      assertHex32({ sellerKey });
      const state = (await latestLedger()).sellers.get(sellerKey);
      return state
        ? { ...state }
        : { registered: false, deliveryCount: 0, reviewCount: 0, ratingSum: 0 };
    },

    async listReviews(fromIndex = 0): Promise<MidnightReviewRecord[]> {
      if (!Number.isInteger(fromIndex) || fromIndex < 0) {
        throw new TrustTagError(
          "VALIDATION_FAILED",
          "fromIndex must be a whole number, 0 or more.",
        );
      }
      await syncReviewLog();
      return log.slice(fromIndex).map((record) => ({ ...record }));
    },

    async isReviewRecorded(
      sellerKey: Hex32,
      nullifier: Hex32,
      reviewHash: Hex32,
    ): Promise<boolean> {
      assertHex32({ sellerKey, nullifier, reviewHash });
      const review = (await latestLedger()).reviews.get(nullifier);
      return (
        review?.sellerKey === sellerKey && review.reviewHash === reviewHash
      );
    },
  };
}
