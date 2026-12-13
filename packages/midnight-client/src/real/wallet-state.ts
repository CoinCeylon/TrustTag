/**
 * Saves the operator wallet's synced state so a server restart takes seconds, not the ~16 min
 * of a fresh Midnight wallet sync. The state is as private as the seed: it lives outside the
 * repo in ~/.trusttag/wallet-state (folder 0700, file 0600), named by a hash, never the seed.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";

/** The three serialized parts of a Midnight wallet. */
export const SavedWalletStateSchema = z.object({
  version: z.literal(1),
  savedAt: z.string(),
  shielded: z.string().min(1),
  unshielded: z.string().min(1),
  dust: z.string().min(1),
});

/** One saved wallet state, as written to disk. */
export type SavedWalletState = z.infer<typeof SavedWalletStateSchema>;

/** Where this network + seed's wallet state is kept. The file name is a hash, not the seed. */
export function walletStatePath(
  network: string,
  seedHex: string,
  baseDir: string = path.join(homedir(), ".trusttag", "wallet-state"),
): string {
  const id = createHash("sha256")
    .update(`trusttag-wallet-state:${network}:${seedHex}`)
    .digest("hex")
    .slice(0, 16);
  return path.join(baseDir, `${network}-${id}.json`);
}

/** Reads a saved state; null if there is none or it is unreadable (then we sync from scratch). */
export async function loadWalletState(
  file: string,
): Promise<SavedWalletState | null> {
  try {
    const parsed = SavedWalletStateSchema.safeParse(
      JSON.parse(await readFile(file, "utf8")),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Writes the state atomically (temp file, then rename), readable by the owner only. */
export async function saveWalletState(
  file: string,
  parts: Pick<SavedWalletState, "shielded" | "unshielded" | "dust">,
): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const state: SavedWalletState = {
    version: 1,
    savedAt: new Date().toISOString(),
    ...parts,
  };
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(state), { mode: 0o600 });
  await rename(temp, file);
}

/** Deletes a saved state that failed to restore, so the next start syncs cleanly. */
export async function forgetWalletState(file: string): Promise<void> {
  await rm(file, { force: true });
}
