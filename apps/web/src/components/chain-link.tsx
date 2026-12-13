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
      <span aria-hidden>⛓</span> {label}
      <span className="font-mono text-[11px] text-slate-500">
        {" · "}
        {STRINGS.chain.tx} {shortTxId(chainRef.txId)}
      </span>
      {chainRef.mock ? (
        <span className="text-slate-500"> {STRINGS.common.demo}</span>
      ) : null}
    </>
  );
  const className = "inline-flex items-center gap-1 text-xs text-brand";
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
