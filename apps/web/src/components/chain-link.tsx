/**
 * <ChainLink chainRef={…}>: points at a transaction on a blockchain.
 * Links to the explorer when there is one; otherwise shows the short transaction ID, so the
 * demo can still point at it (DEMO_SCRIPT fallback). Adds "(demo)" for mock transactions.
 */
import type { ChainRef } from "@trusttag/shared";
import { STRINGS } from "@/lib/strings";

/** Shortens a transaction ID to its first and last few characters. */
export function shortTxId(txId: string): string {
  return txId.length <= 16 ? txId : `${txId.slice(0, 8)}…${txId.slice(-6)}`;
}

/** Small chain reference: "Midnight proof · tx 00c34937…c13d8e". */
export function ChainLink({ chainRef }: { chainRef: ChainRef | null }) {
  if (!chainRef) return null;
  const label =
    chainRef.chain === "midnight"
      ? STRINGS.chain.midnight
      : STRINGS.chain.cardano;
  const text = (
    <>
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        fill="none"
        className="h-3.5 w-3.5 shrink-0"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6.5 9.5l3-3" />
        <path d="M9 11l-1.2 1.2a2.5 2.5 0 01-3.5-3.5L5.5 7.5" />
        <path d="M7 5l1.2-1.2a2.5 2.5 0 013.5 3.5L10.5 8.5" />
      </svg>
      <span>{label}</span>
      <span className="font-mono text-[11px] text-ink/60">
        {" · "}
        {STRINGS.chain.tx} {shortTxId(chainRef.txId)}
      </span>
      {chainRef.mock ? (
        <span className="text-ink/60"> {STRINGS.common.demo}</span>
      ) : null}
    </>
  );
  const className = "inline-flex items-center gap-1 text-xs font-semibold text-primary";
  if (!chainRef.explorerUrl) {
    return (
      <span className={className} title={chainRef.txId}>
        {text}
      </span>
    );
  }
  return (
    <a
      href={chainRef.explorerUrl}
      target="_blank"
      rel="noreferrer"
      className={`${className} underline-offset-2 hover:underline`}
      title={chainRef.txId}
    >
      {text}
    </a>
  );
}
